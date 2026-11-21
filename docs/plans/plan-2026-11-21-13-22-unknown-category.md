# Plan: Unknown category

Status: Approved (2026-11-21)

## Reference

[design-2026-11-21-13-22-unknown-category.md](../design/design-2026-11-21-13-22-unknown-category.md)

## Behaviors to test

Services from `createServices(memoryDb(), fakeClient, now)`; the in-memory database runs every migration.

Unknown and choices (new `tests/unit/categories/categories.unknown.test.ts`):

1. choices returns Unknown (id 0, `Unknown`, expenses, not mandatory, not regular, `#d1d5db`) when there are no other categories.
2. choices returns every category by name in alphanumeric order, then Unknown.
3. list leaves Unknown out, and its total counts only the user's categories.
4. list with a filter that Unknown matches (type expenses, mandatory no) still leaves it out.
5. get(0) returns Unknown.

Guards (same file):

6. update(0) fails with "Unknown is an immutable built-in category" and changes nothing.
7. delete(0) fails with "Unknown is an immutable built-in category" and keeps it.
8. create with the name `unknowns` fails on `name` with "Unknown is a built-in category name".
9. update of another category to the name `Unknown` fails on `name` with "Unknown is a built-in category name".
10. import of a row named `Unknown` counts it as a duplicate and adds nothing.

Batch and export (same file):

11. batchUpdate by ids [0, other] updates the other only and reports `updated: 1`; Unknown is unchanged.
12. batchUpdate by a filter Unknown matches leaves it unchanged and out of the count.
13. batchDelete by ids [0, other] deletes the other only, with `failed: 0` and no errors; Unknown stays.
14. batchDelete by a filter Unknown matches keeps it and leaves it out of the counts.
15. export by ids [0, other] and by a filter Unknown matches has no Unknown row.

Expenses (`tests/unit/expenses/`):

16. create and update accept category_id 0 (`expenses.crud.test.ts`).
17. create without category_id still fails with the required error (`expenses.crud.test.ts`).
18. import of a row with a blank category gives category_id 0, mandatory false, regular false (`expenses.import.test.ts`).
19. import of a file without a Category column gives category_id 0 to every row.
20. import of a row with category `unknown` gives category_id 0 and creates no category (`created` is empty).
21. describe lists `category` as an optional import field.
22. export writes `Unknown` in the category column of an expense with category_id 0 (`expenses.export.test.ts`).

Reports (`tests/unit/reports/`):

23. summary has an Unknown row, counted in totals and shares, when its total in the period is not 0 (`reports.summary.test.ts`).
24. summary has no Unknown row when its only expenses in the period are 0; another category with only 0 expenses keeps its row.
25. monthlySummary has no Unknown row when its total is 0 (`reports.monthly.test.ts`).
26. comparison has no Unknown row when it is 0 on both sides, and has one when it is not 0 on one side (`reports.comparison.test.ts`).
27. categoryHistory has no Unknown when it is 0 in every year of the range, and has it when it is not 0 in one year (`reports.category-history.test.ts`).

IPC (`tests/unit/ipc/`):

28. `categories:choices` is a registered channel and returns the service result.

## Also in this commit

- Migration `0007_unknown_category.sql` with its snapshot and journal entry.
- Fixtures and existing tests that count categories or expect a required category in import adjusted to the new rules.
- Docs: `docs/categories.md`, `docs/expenses.md`, `docs/reports.md`, `docs/data-storage.md`, `electron/README.md` (fixed catalog rows include Unknown), and `docs/design/user-interface.md` (5.1 Category field, Bulk Update default and import; 1.1 Donut "Other" `#8b929c`; roadmap "Release 3.2: Unknown Category" with this item checked).
- `CHANGELOG.md` and the version bump, set when the PR is opened, after Release 3.1 is in `main`.

## Out of scope

- The Expenses page Category field and import mapping in the renderer: Release 4 adapts to `choices()` and the optional Category column.
- Hiding zero rows of other categories in reports.
- Handling an existing user category named `Unknown` in old databases: the app has no users yet.
