---
name: pull-request
description: Create, update, or merge a pull request. Use when the user asks to open a PR, edit a PR title or description, or merge a PR. Do NOT trigger for commits without a PR or for changelog edits alone (use update-changelog).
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

## Description

The changelog section verbatim. No `## Summary`, no `Test plan` or `Test` section, no extra notes.

Always open the PR as a draft. The user reviews and comments on the draft first, and the Quality gate does not run on drafts.

A hook checks before `gh pr create`, and before a `gh pr edit` that changes the description, that the description is the changelog section of the version and nothing else, so no attribution line is added to it. Give it with `--body-file` and a path written out in the command, without a shell variable, so the hook can read the file.

A hook checks the length of the branch name before `gh pr create`, and runs every local check (lint, types, all tests, build, e2e) before `gh pr create`, `gh pr ready`, and a `git push` to a branch whose PR is ready. Before the checks it makes sure nothing is left uncommitted, untracked files included: everything the release changes, its docs too, is committed by the time the PR is created. It blocks the command when the folder has uncommitted changes or a check fails. Commit what is left, or fix the failure, and run the command again; never go around the hook.

```bash
gh pr create --draft --base main --title "<name>" --body-file <section-file>
```

When the changelog section changes before merge, update the PR with `gh pr edit <N> --title ... --body-file ...` so they stay in sync.

## Ready for review

Mark the PR ready only when the user asks. This starts the Quality gate, which checks the version, the changelog, the types, and the seed. The unit tests run only in the hook, so commit everything a push needs before pushing to a ready PR.

```bash
gh pr ready <N>
```

## Merge

Merge only a PR that is ready for review with a green Quality gate. When the user asks to merge, always squash and merge. The squash commit subject is `<name> (#<N>)`, and its body is the changelog section followed by a blank line and the co-author trailer.

```bash
gh pr merge <N> --squash --subject "<name> (#<N>)" --body-file <merge-body-file>
```

Merge body example for 0.5.1:

```
### Added

- Release workflow that tags each new version on main and publishes installers to a draft GitHub release.
- CI check that every pull request bumps the version.

Co-authored-by: Claude Opus 5.5 <noreply@anthropic.com>
```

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
- [ ] `package.json` version differs from `main` (CI fails otherwise) and matches the changelog section used.
- [ ] `CHANGELOG.md` has no `[Unreleased]` section.
- [ ] Title is the feature name only.
- [ ] Description is the changelog section only.
- [ ] Merge is squash, subject `<name> (#<N>)`, body ends with the co-author trailer.
