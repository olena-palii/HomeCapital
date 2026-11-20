# Plan: CSV export

Status: Approved (2026-11-20)

## Reference

[design-2026-11-20-01-16-csv-export.md](../design/design-2026-11-20-01-16-csv-export.md)

## Behaviors to test

Tracer through `CategoriesPage`, `tests/component/pages/CategoriesPage.test.tsx`, with `installFakeApi`:

1. Export CSV asks `categories.export` for the matching records with the shown columns and saves the rows through `files.saveCsv` as `categories-{today}.csv`, with the column headers in the first row.

`FileService`, `tests/unit/files/files.test.ts`, with a fake `chooseSavePath` and `write`:

2. `saveCsv` writes the rows to the chosen path as CSV with a UTF-8 byte order mark, and returns the path.
3. a cell with a comma, a quote, or a line break is quoted, so the file reads back to the same rows.
4. when the user cancels, nothing is written and the result is `{ saved: false }`.
5. a failed write returns its message as an issue.
6. the dialog starts with the given file name.

IPC, `tests/unit/ipc/`:

7. `files.saveCsv` is reachable from the renderer, and its call log shows the file name and the row count, not the cells.

Export on the page:

8. the export ignores the selection: with rows ticked it still asks for every matching record, with the current filters, search, and sort and no `excludeIds`.
9. hidden columns are left out of the request and of the header, in table order.
10. Export CSV is disabled with no matching records and with every column hidden.
11. a canceled save shows nothing.
12. a failed export, a failed save, and a rejected call open "Could not export" with the message; OK, X, and Esc close it.

Categories:

13. the Type column shows the type as stored: `expenses`, `taxes`, `commissions`.

Docs in the same commit: the `user-interface.md` changes of the design, and the roadmap item checked.

## Out of scope

- File names with the year (Release 4, pages that depend on the year).
- A notice after a save, and Show in folder.
- Import CSV (next item).
