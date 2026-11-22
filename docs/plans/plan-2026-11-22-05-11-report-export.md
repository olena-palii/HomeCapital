# Plan: Report export

Status: Approved (2026-11-22)

## Reference

[design-2026-11-22-05-11-report-export.md](../design/design-2026-11-22-05-11-report-export.md)

## Behaviors to test

Tracer through `ExpensesReportPage`, `tests/component/pages/ExpensesReportPage.test.tsx` (`installFakeApi`):

1. Export CSV of Expense Summary saves `expense-summary-2025.csv` through `files.saveCsv`, with the full headers and the currency, a row per category, and the Total row, amounts and percentages as plain numbers.

File formats, `tests/unit/renderer/formatters.test.ts`:

2. `fileAmount` writes two decimals with a point and no thousands separators, negatives with a minus: `1234.5` → `1234.50`, `-0.004` → `0.00`.
3. `filePercent` writes one decimal without a sign: `66.666` → `66.7`, `100` → `100.0`.

`ReportTable` and `reportCsv`, `tests/component/reports/ReportTable.test.tsx`:

4. columns described by `kind` show text as is, amounts through `formatAmount`, and percentages through `formatPercent` in `text-muted`, `text` in the Total row (the existing table tests, on `kind`).
5. `reportCsv` gives the header row of the file headers (the table header where a column has none), one row per row, and the Total row, with text as is and amounts and percentages in the file format.

`ReportSection`, `tests/component/reports/ReportSection.test.tsx`:

6. Export calls `onExport` with the node of the content.
7. while `exporting` the export button is disabled.

`useReportExport`, through `ExpensesReportPage` (`vi.mock('html-to-image')`):

8. Export PNG of Expenses by Category draws the section's content and saves the image as `expenses-pie-chart-2025-EUR.png` through `files.savePng`.
9. Export PNG of Expense History saves `expense-history-2024-2025-EUR.png`; Export CSV of Expense Monthly saves `expense-monthly-2025.csv` with the monthly rows.
10. the export button of a section is disabled until its save answers.
11. a failed save, a rejected call, or a failed drawing opens "Could not export" with the error message; OK closes it.
12. a canceled save shows nothing.

`FileService.savePng`, `tests/unit/files/files.test.ts`:

13. writes the bytes of the PNG data URL to the chosen path and returns the path.
14. a canceled dialog writes nothing and returns `{ saved: false }`.
15. a data URL that is not a PNG, or a failed write, is an issue; nothing is written for a wrong data URL.

IPC, `tests/unit/ipc/handlers.test.ts`:

16. `files:savePng` is registered with the other methods, and its call is logged with the file name and the length of the image data, never the image (`tests/unit/ipc/logging.test.ts`).

Gallery, `tests/component/gallery.test.tsx`:

17. the report table examples, on `kind`, still show every example.

## Out of scope

- The look of the drawn image: `toPng` is replaced in tests.
- The file type of the save dialog in `main.ts` (`chooseSavePath`), which only the running app exercises.
- Exports of the comparison pages: Release 7.
