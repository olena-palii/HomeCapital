---
name: document-feature
description: Document business logic changes. Trigger when adding or changing business logic. Do NOT trigger for pure UI styling changes, layout tweaks, or refactors that don't change behavior.
---

# Document Feature

After implementing or modifying business logic, create or update the feature's documentation file in the `docs/` folder. Ignore `docs/superpowers` subfolder.

## File

Each feature gets its own file: `docs/<feature-slug>.md`

Prefer updating an existing file rather than creating a new one.

## Document structure

Use this exact template:

```markdown
# [Feature Name]

## Purpose
One or two sentences explaining *why* this feature exists — the business problem it solves.

## What it does
A concise description of the feature's behavior from a business perspective. No implementation details — describe what happens, not how.

## Workflow example
A concrete step-by-step example showing a user interacting with the feature:

1. User does X
2. System responds with Y
3. User sees Z

## Acceptance criteria
- [ ] Criterion 1 — observable outcome that confirms the feature works correctly
- [ ] Criterion 2
- [ ] ...
```

## Tips

- Write from the user's perspective, not the developer's. Avoid mentioning React components, database tables, or function names.
- Acceptance criteria should be testable by a non-developer — describe what a user would see or be able to do.
- If you're unsure whether a change is business logic or just UI, ask: "Does this change what the app *does*, or only how it *looks*?" If the former, document it.
