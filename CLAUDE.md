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

- Code must be clear without comments: a name, a constant, a type, or a smaller function explains it.
- A comment only for a reason the code cannot show: a workaround, an external constraint, a non-obvious order.
- No JSDoc that restates names, parameters, return values, or types.
- In workflows and scripts, the step name is the documentation.
