---
name: tdd
description: 'Test-driven development for new behavior or bug fixes. RED → GREEN: write a failing test, then minimal code to pass. Use when adding or changing business logic, or fixing a behavior bug. Do NOT trigger for adding tests for existing behavior (use backfill-tests), pure refactors, DB changes without behavior change, UI-only bugs (typos, CSS), or documentation updates.'
---

# TDD

Tests should verify behavior through public interfaces, not implementation details. Code can change entirely; tests shouldn't.

## Before starting

- [ ] Plan file (`docs/plans/plan-*.md`, temporary and ignored by git, design in `docs/design/`) handed in → its **Behaviors to test** list = backlog. Implement in order. Read them from the worktree; never commit them.
- [ ] If no plan and task non-trivial → ask for `plan` skill first.

Do not start otherwise.

## Incremental loop

One small issue at a time. Never bundle. For each remaining behavior: **One test → one implementation → repeat.**
Never write multiple tests first and then all the code — that produces tests for imagined behavior, insensitive to real changes.

1. Write test for new/broken behavior.
2. RED: Run it. It must fail for the _right reason_ (missing feature or reproduced bug). Warning: test breaks on refactor but observable behavior didn't change → test was bad.
3. GREEN: Write the minimum code to make it pass.

Rules:

- Only enough code to pass current test
- Don't anticipate future tests

**Definition of done per cycle:**

- [ ] Test describes behavior, not implementation
- [ ] Test uses public interface only
- [ ] Test would survive internal refactor.
- [ ] Code is minimal for this test
- [ ] No speculative features added

## Deeper references

- [tests.md](references/tests.md) — how to write tests.
- [mocking.md](references/mocking.md) — when to mock (boundaries only).

## Refactor

After all behaviors are in and all tests pass refactor using `refactor` skill.

## Checklist before finishing

- [ ] All planned behaviors have tests
- [ ] `npm test && npm run build && npm run test:e2e` all green
- [ ] Lasting knowledge of the design is in the feature docs (`document-feature`), not only in the temporary files
