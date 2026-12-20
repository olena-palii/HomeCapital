# CLAUDE.md

Desktop app for tracking and analyzing personal finances.

## Approach

- Read existing files before writing. Don't re-read unless changed.
- Thorough in reasoning, concise in output.
- Skip files over 100KB unless required.
- No sycophantic openers or closing fluff.
- No emojis or em-dashes.
- Do not guess APIs, versions, flags, commit SHAs, or package names. Verify by reading code or docs before asserting.

## Comments

- No comments in code. The reason goes into a name, a type, a constant, a test, or `docs/`.
- A tool directive (`eslint-disable`, `@ts-expect-error`) states its reason.
- The `code/no-comments` lint rule enforces this.
