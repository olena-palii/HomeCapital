# Plan — Bulk Update common values

Status: Approved (2026-11-24)

## Reference

[design-2026-11-24-10-04-bulk-update-common-values.md](../design/design-2026-11-24-10-04-bulk-update-common-values.md)

## Behaviors to test

Service:

1. `batchValues` of selected expenses answers the date, currency, category, and flags they share, and `null` for the
   fields in which they differ → `tests/unit/expenses/expenses.batch.test.ts`.
2. `batchValues` answers only the fields batch update may change: no original amount →
   `tests/unit/expenses/expenses.batch.test.ts`.
3. a description that is empty on every selected record answers `null` → `tests/unit/expenses/expenses.batch.test.ts`.
4. a selection by search and filter with unticked ids counts only the records it matches →
   `tests/unit/expenses/expenses.batch.test.ts`.
5. an empty selection answers `null` for every field → `tests/unit/expenses/expenses.batch.test.ts`.
6. `batchValues` of balances answers the account they share by its id → `tests/unit/balances/balances.crud.test.ts`.
7. `batchValues` of categories answers the color and the flags they share →
   `tests/unit/categories/categories.batch.test.ts`.
8. the renderer reaches `batchValues` of every table that has `batchUpdate` → `tests/unit/ipc/handlers.test.ts`.

Dialog:

9. a field with a common value starts with it, and no checkbox is ticked →
   `tests/component/data/BulkUpdateDialog.test.tsx`.
10. a field without a common value starts with the bulk value of the page, else with its default →
    `tests/component/data/BulkUpdateDialog.test.tsx`.

Page:

11. Update asks for the common values of the selection and opens the dialog with them →
    `tests/component/pages/DataPage.test.tsx`.
12. a failed load of the common values opens the dialog with the starts of a selection that shares nothing →
    `tests/component/pages/DataPage.test.tsx`.
13. Expenses: Date, Original Currency, and Category start with what the selected expenses share, and empty when they
    differ; Mandatory and Regular keep their defaults when they differ →
    `tests/component/pages/ExpensesPage.test.tsx`.
14. Balances: Account and Original Currency start with what the selected balances share, and empty when they differ →
    `tests/component/pages/BalancesPage.test.tsx`.
15. Accounts: Institution and Currency start with what the selected accounts share and empty when they differ; Type
    and Status keep their defaults when they differ → `tests/component/pages/AccountsPage.test.tsx`.
16. Incomes, Commissions, Dividends, Taxes: a date and a dropdown that the selected records do not share start
    empty → the page test of each (`tests/component/pages/<Page>.test.tsx`).

Docs, after the behaviors: `docs/design/user-interface.md` 4.3 Bulk Update and the Bulk update line of every page
card; the Batch update section of every feature doc.

## Out of scope

- Ticking a checkbox automatically.
- Showing in the dialog that the selected records differ in a field.
- A change to `batchUpdate` or to the fields it may change.
