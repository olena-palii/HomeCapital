# Plan: Zero amounts

Status: Approved (2026-11-17)

## Reference

[design-2026-11-17-11-41-zero-amounts.md](../design/design-2026-11-17-11-41-zero-amounts.md)

## Behaviors to test

Services from `createServices(memoryDb(), fakeClient, now)`.

Create and update (`tests/unit/expenses/expenses.crud.test.ts`):

1. create accepts original_amount 0 and returns it as 0.
2. create rejects a negative original_amount with "Original_amount must be 0 or greater" (replaces `rejects original_amount of zero or below`).
3. update to original_amount 0 is accepted.

Conversion (`tests/unit/expenses/expenses.conversion.test.ts`):

4. an expense of 0 converts to 0 in every default currency.

Import (`tests/unit/expenses/expenses.import.test.ts`):

5. import of a row with amount 0 imports it.
6. import of a negative amount (`-3`, `−3`) rejects the row with "Original_amount must be 0 or greater" (updates the two existing tests).
7. import guesses the number format from the amount column (`1 234,5`) when no format is given.

Rates (`tests/unit/rates/`): the existing tests that a rate of 0 or below is rejected with "Rate must be greater than 0" stay as they are.

## Also in this commit

- Docs: `docs/expenses.md` (original amount 0 or greater; import rejects a bad or negative amount), `docs/import.md` (a field that does not take negative numbers), `electron/README.md` (convertible table `original_amount` is a `NonNegativeNumberField`), and the roadmap item in `docs/design/user-interface.md` checked.

## Out of scope

- Negative amounts and refunds.
- Front-end validation of the Amount field: Release 4.
