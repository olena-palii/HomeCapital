# Plan: Import duplicates file

Status: Approved (2026-11-17)

## Reference

[design-2026-11-17-18-39-import-duplicates.md](../design/design-2026-11-17-18-39-import-duplicates.md)

## Behaviors to test

Services from `createServices(memoryDb(), fakeClient, now)`. Behaviors go through `import` of each service.

Rename (existing tests):

1. import returns the failed rows as `failedRows` (existing `errors` assertions read `failedRows`, content unchanged).

Categories (`tests/unit/categories/categories.import.test.ts`):

2. import of a name already stored returns the file's header and that row, as in the file, in `duplicateRows`.
3. import of names repeated within the file returns the later copies in `duplicateRows`.
4. import without duplicates returns an empty `duplicateRows`.

Rates (`tests/unit/rates/rates.import.test.ts`):

5. import of a row equal to the stored rate returns it in `duplicateRows`; a row with a changed rate is updated and is not in it.
6. import of a key repeated within the file returns the later row in `duplicateRows`.

Expenses (`tests/unit/expenses/expenses.import.test.ts`):

7. import of an expense already stored returns that row in `duplicateRows`.
8. with M stored and N identical rows in the file, `duplicateRows` holds the first M copies in file order.

Shared shape (`tests/unit/expenses/expenses.import.test.ts`):

9. `duplicateRows` keeps the file's header and raw cells (untrimmed, original number and date formats), without an extra column.
10. `duplicateRows` lists rows in file order when duplicates, failed rows, and imported rows are mixed, and `duplicates` equals its row count.

## Also in this commit

- Docs: `docs/import.md` duplicates table rule; `docs/expenses.md`, `docs/categories.md`, `docs/rates.md` workflows mention the duplicates table; the roadmap item in `docs/design/user-interface.md` checked.

## Out of scope

- `BatchDeleteResult.errors`: keeps its name.
- Download Duplicates in the interface: Release 3.
