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

## Description

The changelog section verbatim. No `## Summary`, no `Test plan` or `Test` section, no extra notes.

```bash
gh pr create --base main --title "<name>" --body-file <section-file>
```

When the changelog section changes before merge, update the PR with `gh pr edit <N> --title ... --body-file ...` so they stay in sync.

## Merge

When the user asks to merge, always squash and merge and delete the branch. The squash commit subject is `<name> (#<N>)`, and its body is the changelog section followed by a blank line and the co-author trailer.

```bash
gh pr merge <N> --squash --delete-branch --subject "<name> (#<N>)" --body-file <merge-body-file>
```

`--delete-branch` deletes the remote and local branch after the merge and switches to `main`.

Merge body example for 0.5.1:

```
### Added

- Release workflow that tags each new version on main and publishes installers to a draft GitHub release.
- CI check that every pull request bumps the version.

Co-authored-by: Claude Opus 5.5 <noreply@anthropic.com>
```

## Tag

Do not tag manually. Every merge to `main` is a release: `.github/workflows/release.yml` tags `vX.Y.Z` and publishes a draft GitHub release titled `X.Y.Z - <name>` with the changelog section as notes. Point the user to the Release run in Actions.

## Checklist

- [ ] `package.json` version differs from `main` (CI fails otherwise) and matches the changelog section used.
- [ ] `CHANGELOG.md` has no `[Unreleased]` section.
- [ ] Title is the feature name only.
- [ ] Description is the changelog section only.
- [ ] Merge is squash, subject `<name> (#<N>)`, body ends with the co-author trailer.
- [ ] Branch is deleted after the merge.
