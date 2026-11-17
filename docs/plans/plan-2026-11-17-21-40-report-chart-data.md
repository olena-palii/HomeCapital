# Plan: Report data for charts

Status: Approved (2026-11-17)

## Reference

[design-2026-11-17-21-40-report-chart-data.md](../design/design-2026-11-17-21-40-report-chart-data.md)

## Behaviors to test

Services from `newReportServices()` (`tests/unit/reports/helpers.ts`), through `expenseReports`.

Color:

1. summary rows carry their category's color, and the Total row a null color (`reports.summary.test.ts`; tracer).
2. monthlySummary rows carry the color (`reports.monthly.test.ts`).
3. comparison rows carry the color, and the Total row a null color (`reports.comparison.test.ts`).

Comparison (`reports.comparison.test.ts`):

4. rows are sorted by the absolute difference, largest first, a decrease and an increase alike (replaces the sort by name).
5. rows with the same absolute difference are sorted by name.
6. a category with spending only in the second period has a change of 100%, plain and monthly.
7. a category with spending only in the first period has a change of -100%, and the totals of two empty periods 0%.

Donut slices (`reports.summary.test.ts`):

8. with up to 10 categories, every category with spending is one slice, largest first, with its color, total, and share.
9. with more than 10 categories, the 9 largest are slices and the rest is one `Other` slice with their sum and share.
10. a category whose total is 0 is not a slice, and a period without spending has no slices.
11. monthlySummary returns no slices.

## Also in this commit

- Docs: `docs/reports.md` (row color, comparison order, change from zero, donut slices); the roadmap item in `docs/design/user-interface.md` checked.

## Out of scope

- Charts and tables in the interface: Releases 6 and 7.
- Hiding categories whose total is 0 from the report tables.
