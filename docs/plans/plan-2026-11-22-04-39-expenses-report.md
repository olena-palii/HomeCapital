# Plan: Expenses report

Status: Approved (2026-11-22)

## Reference

[design-2026-11-22-04-39-expenses-report.md](../design/design-2026-11-22-04-39-expenses-report.md)

## Behaviors to test

Tracer through `ExpensesReportPage`, `tests/component/pages/ExpensesReportPage.test.tsx` (`installFakeApi`):

1. shows "Expenses Report" and the "Expenses by Category" donut, with the year's total in the center, from `summary` called with the period of the year from `years.list` and the currency.

`reportYears`, `tests/component/pages/reports/years.test.ts`:

2. gives the period of the year as the year list has it, and the first and last year of the list as the range.
3. a year not in the list gives its calendar year; an empty list gives the year for both ends of the range.
4. reads the year list again on every call.

`ReportTable`, `tests/component/reports/ReportTable.test.tsx`:

5. shows a header row, one row per row, and the Total row last, each cell with the value its column gives.
6. headers are Overline `text-secondary` on `surface-muted`; every cell has 12px padding; headers and values do not wrap.
7. the first column is Body `text`, left aligned; the others are Numeric, right aligned, at least `10ch` wide; `muted` columns are `text-muted`.
8. the Total row is bold on `surface-subtle`, every cell `text`.
9. a first-column value longer than the cut length ends with "..." and shows the whole text in a tooltip on hover.
10. the table is as wide as its container, in a `border` frame with an 8px radius, rows separated by `border` lines; rows have no hover background.
11. in a container narrower than the columns, the table scrolls horizontally inside its frame and the first column stays at the left edge with the background of its row.

`ExpensesReportPage`:

12. the sections are, in order: Expenses by Category, Expense Summary, Expense Monthly, Expense History.
13. Expense Summary shows one row per category and the Total row, in the columns of 6.1, amounts formatted and percentages muted, from the same `summary` answer as the donut.
14. Expense Monthly shows the rows and totals of `monthlySummary`, called with the same period.
15. Expense History shows the five lines of 6.1 with one point per year, from `history` called with the first and last year of the list.
16. with no expenses in the year, the donut and both tables show "No data available for {year}"; with every year at zero, Expense History shows "No expense history available".
17. a section whose call fails shows "Could not load the report"; the others show their data.
18. a change of the year or the currency calls every backend method again with the new year and currency.
19. `onDataChanged` shows the refresh pill and keeps the numbers; Refresh calls every backend method again and hides the pill.
20. no section has an export button.

`App`, `tests/component/layout/App.test.tsx`:

21. Reports → Expenses opens "Expenses Report" for the year and currency of the header, the currency's symbol in the donut center.

Gallery, `tests/component/gallery.test.tsx`:

22. the Reports page has a "Report table" section with "Expense Summary", "Long category names", and "Narrow, 400px".

## Out of scope

- Export PNG and Export CSV, their file names, and what an exported PNG says: Report export.
- Reloading only the calls that depend on the changed value: Expense History reloads on a change of the year too.
- Earnings, investments, and capital reports.
