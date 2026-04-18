---
name: update-changelog
description: Update the changelog for the release consistently during the development process for every notable change, not just releases.
---

# Update Changelog

Maintain a human-readable, up-to-date `CHANGELOG.md` at the project root. Update version in `package.json` and `CHANGELOG.md` together to keep them in sync.

## Changelog format

- Follow the [changelog-format.md](assets/changelog-format.md) format.
- Group changes by type: Added, Changed, Deprecated, Removed, Fixed, Security.
- Each entry should be specific, actionable, and relevant to users or developers.
- Use reverse chronological order (latest changes at the top).
- Include version numbers, release dates, release name for each release section.
- Keep an `Unreleased` section at the top for ongoing changes.
- Do not use commit logs or auto-generated logs as a substitute.
- Reference the changelog in documentation and review processes.
- Follow semantic versioning principles when categorizing changes.

## Semantic Versioning

Given a version number MAJOR.MINOR.PATCH, increment the:

- MAJOR version when you make incompatible API changes
- MINOR version when you add functionality in a backward compatible manner
- PATCH version when you make backward compatible bug fixes
