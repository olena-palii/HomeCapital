---
name: qa
description: Use when user asks to "find untested behavior", "audit tests", "coverage report", or "compare docs with tests". Do NOT trigger for adding new behavior (use tdd), refactors, or UI-only checks.
---

# QA

Compare documented behaviors with existing tests. Produce a coverage report that flags each documented rule as covered, partial, or missing — read-only, never changes feature code or tests.

## Before starting

- [ ] Find out which doc in `docs/*.md` is in scope. Ask if unclear. If many → ask user to pick one or a few to start with.
- [ ] Do not review more than one doc at a time.
- [ ] Test suite is green: `npm test && npm run test:seed && npm run test:performance && npm run test:e2e`. Contract tests call real third-party APIs, so they are scanned but not run.

Do not start otherwise.

## 1. Extract documented behaviors

Read each in-scope doc end-to-end. For every doc, list every **testable** behavior:

- Each `- [ ]` item under **Global rules** or per-capability **Rules**.
- Each **Workflow** step that asserts an observable outcome (skip pure UI navigation).
- Each capability bullet under **Capabilities** that names a distinct outcome.

Skip prose that only describes purpose or motivation. Record the doc heading for each item so it's easy to trace back.

**Definition of done:** flat list of behaviors per doc, each tagged with its source heading.

## 2. Map behaviors to tests

For each behavior, search `tests/unit/<domain>/*.test.ts`, `tests/seed/*.test.ts`, `tests/performance/*.test.ts`, `tests/contract/*.test.ts`, and `tests/e2e/*.spec.ts`. Match on `describe` / `it` / `test` titles and on assertions inside. Verify the test asserts the behavior through the public interface (per [tdd/references/tests.md](../tdd/references/tests.md)) — a test that only exercises a code path without asserting the documented outcome does not count.

Assign one status per behavior:

- `covered` — at least one test asserts the behavior through a public interface.
- `partial` — happy path covered but an explicit sub-rule (error case, edge case named in the doc) is not, or vice versa.
- `missing` — no test asserts the behavior.

For `covered` and `partial`, record matched test file(s) and `it` title(s). For `partial`, note exactly what's missing. For `missing`, leave tests blank.

While scanning, also note any test asserting a behavior **not** in the doc — collect these for an "Undocumented behaviors" section.

**Definition of done:** every behavior has a status; every covered/partial entry has at least one test reference.

## 3. Write coverage report

Write to `docs/qa/coverage-<feature>.md` (one report per feature doc). Use [assets/report-template.md](assets/report-template.md) as the structure.

Group behaviors by doc section in the same order as the doc. Keep behavior text close to the doc wording so a reader can ctrl-F between the two files.

**Definition of done:** report file exists, every behavior from step 1 appears with a status, summary counts match the body.

## Checklist before finishing

- [ ] Every documented behavior appears in the report exactly once
- [ ] Every status is one of: `covered`, `partial`, `missing`
- [ ] Report path printed to user
- [ ] No feature code or test files were modified
