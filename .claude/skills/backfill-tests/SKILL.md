---
name: backfill-tests
description: Add tests for existing untested behavior, implementation is not changed. Use when adding tests for existing behavior or missing coverage. Do NOT trigger for new behavior or bug fixes (use tdd), pure refactors, or UI-only checks.
---

# Backfill tests

Add tests around existing behavior without changing the implementation. Tests verify behavior through public interfaces, not implementation details.

## Before starting

- [ ] Coverage report (`docs/qa/coverage-*.md`) handed in → its `missing` / `partial` entries = backlog. Implement in order.
- [ ] If no coverage report → ask for `qa` skill first, or confirm scope manually.
- [ ] Full test suite is green: `npm test && npm run test:e2e`.

Do not start otherwise.

## Incremental loop

One test at a time. Never bundle. For each missing test:

1. Write test describing existing behavior.
2. GREEN: Run it. It must pass.

Rules:

- Do not change feature implementation. 
- If a test is correct but fails → behavior diverges from the doc. Stop and flag to user; switch to `tdd` skill if a fix is wanted.

**Definition of done per cycle:**

- [ ] Test describes behavior, not implementation
- [ ] Test uses public interface only
- [ ] Test would survive internal refactor

## Deeper references

- [tests.md](../tdd/references/tests.md) — how to write tests.
- [mocking.md](../tdd/references/mocking.md) — when to mock (boundaries only).

## Checklist before finishing

- [ ] All targeted behaviors have tests
- [ ] No feature code modified
- [ ] `npm test && npm run build && npm run test:e2e` all green
