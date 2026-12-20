---
name: pull-request
description: Create, update, mark ready, or merge a pull request. Use when the user asks to open a PR, edit a PR title or description, says "ready", or asks to merge a PR. Do NOT trigger for commits without a PR or for changelog edits alone (use update-changelog).
---

# Pull Request

The PR title, PR description, and squash commit all come from the version's section in `CHANGELOG.md`. Update the changelog first (see the update-changelog skill), then derive everything from it.

## Source: the changelog section

For version `X.Y.Z` (from `package.json`), find the heading `## [X.Y.Z] - <date> - <name>` in `CHANGELOG.md`.

- **Name**: the `<name>` part of the heading.
- **Section**: everything after the heading up to the next `## [` heading, trimmed. It starts with the first `### Added` / `### Changed` / ... group.

## Title

The feature name from the changelog heading, nothing else.

- Good: `Logging`, `Exchange rates`, `Release workflow`
- Bad: `Release 0.5.1`, `v0.5.1 Logging`, `Logging (#4)`, `feat: logging`

## Branch

Before the PR is created, rename a generated branch such as `claude/import-filter-8c641a`: drop the `claude/` prefix and the `-8c641a` suffix. The whole name is at most 35 characters; shorten a longer one by its meaning. A branch cannot be renamed once it has a PR.

```bash
git branch -m <name>
git push -u origin <name>
```

## Draft

The description is the changelog section verbatim. No `## Summary`, no `Test plan` or `Test` section, no extra notes, no attribution line.

Always open the PR as a draft. The user reviews and comments on the draft first, and the Quality gate does not run on drafts.

```bash
gh pr create --draft --base main --title "<name>" --body-file <section-file>
```

The version of a draft is preliminary: it only says whether the release is a patch, a minor, or a major. Do not look for a number other open PRs have not taken; "ready" and "merge" set the one that follows `main`.

A hook checks the description before `gh pr create` and before a `gh pr edit` that changes it. Give it with `--body-file` and a path written out in the command, without a shell variable, so the hook can read the file. Before `gh pr create`, and before a `git push` to a branch whose PR is ready, the hook also runs `npm run check:release`. It blocks the command when the folder has uncommitted changes, untracked files included, or the check fails. Lint, types, and circular imports are checked before each commit; the tests, the build, and e2e run in the Quality gate, not here. Commit what is left, or fix the failure, and run the command again; never go around the hook.

When the changelog section of a ready PR changes, update the PR with `gh pr edit <N> --title ... --body-file ...` before the push: the push is refused while the description is the old one. A draft needs no edit; "ready" does it.

## Ready

Only when the user says "ready". On the branch of the PR, with everything committed:

```bash
npm run pr:ready
```

It brings `main` in, sets the version, the changelog, and the migration number on top of it, checks the release, pushes, takes the title and the description from the changelog, and marks the PR ready, which starts the Quality gate. When it stops, the PR stays a draft and nothing was pushed.

## Merge

Only when the user says "merge", on the branch of a PR that is ready:

```bash
npm run pr:merge
```

It waits for the Quality gate and squash-merges the commit the gate passed. When `main` has moved, it brings it in, checks the release again, pushes, and waits for the gate again; do not ask the user a second time for that. After three rounds in a row it stops.

`pr:merge` waits for the gate, which takes minutes, so run it in the background. `npm run check:full` runs every code check of the gate locally when the user asks for it. `gh pr ready` and `gh pr merge` are blocked by the hook. Never mark a PR ready or merge it on your own.

## When a command stops

It prints the reason. The branch is as it was, except when a check failed after `main` was brought in: that commit stays, and is not pushed. A red Quality gate names its run: read the failed job's log with `gh run view <run> --log-failed`.

- **No version or no section**: write them (see the update-changelog skill), commit, and run it again.
- **Conflict in other files**: `git merge origin/main`, solve the conflicts, commit, and run it again. In `package.json`, `package-lock.json`, and the heading in `CHANGELOG.md`, set the next version after the one of `main`.
- **The migration has to be made again**: see Migrations in [electron/README.md](../../../electron/README.md). Show the new SQL to the user and wait for a new "ready" or "merge"; SQL the user has not seen is never merged.
- **A check or the Quality gate failed**: fix it, commit, and run it again. After "merge", the fix goes to the PR with `git push` first.
- **The clone is incomplete**: its history is cut before the commit the branch and `main` share. Run `git fetch --unshallow` and run it again; every worktree of the repository gets the history.
- **The app of the worktree is open**: ask the user to close it, and run it again. Never move the database yourself.

## Commands

- `npm run sync:main`: only bring `main` in, with a merge commit, and set the version, the changelog, and the migration number on top of it. Changes nothing when all is right.
- `npm run check:release`: only check the version, the changelog, the title and description of the PR, and the migration. The Quality gate runs it too.

A database in `.dev-data` of the worktree that ran the migration as it was before is moved into `.dev-data/before-<number>/`; the app makes a clean one at its next start. Tell the user where it is. The database of the main checkout is never touched.

## Tag

Do not tag manually. Every merge to `main` runs `.github/workflows/version.yml`, which tags `vX.Y.Z`. Point the user to the Version run in Actions.

## Release

Installers are built only when the user asks. `.github/workflows/release.yml` runs manually: it creates a draft GitHub release titled `X.Y.Z - <name>` with the changelog section as notes, builds the installers of the version on the given ref, and uploads them into the draft.

```bash
gh workflow run release.yml --ref main
```

## Checklist

- [ ] Every change of the release is committed, docs included; no untracked files are left.
- [ ] PR is opened as a draft.
- [ ] `package.json` has a version higher than where the branch started, and `CHANGELOG.md` has its section.
- [ ] `CHANGELOG.md` has no `[Unreleased]` section.
- [ ] Title is the feature name only.
- [ ] Description is the changelog section only.
- [ ] "Ready" and "merge" were said by the user, and done with `npm run pr:ready` and `npm run pr:merge`.
