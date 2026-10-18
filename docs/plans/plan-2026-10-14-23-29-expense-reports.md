Status: Approved (2026-10-14)

# Plan: Expense reports

Status: Approved (2026-10-14)

## Reference

[design-2026-10-14-23-29-expense-reports.md](../design/design-2026-10-14-23-29-expense-reports.md)

## Behaviors to test

All sections run in `npm test` with no network, through `ExpenseReportService` methods; expenses are written through `ExpenseService` with stored rates and a fixed `now` (today `2026-10-14`). Repository reads (`sum`, `min`, `years`) are covered through the service.

### Tracer bullet

1. `summary returns one category row with its total in UAH for a period with one converted expense`.

### Validation

2. `summary rejects a missing currency with "Currency is required"`.
3. `summary rejects a currency that is not default with "Currency PLN is not a default currency"`.
4. `summary rejects a missing from and to with "Date from is required"`.
5. `summary rejects a date that is not a real calendar day`.
6. `summary rejects from later than to with "Date from cannot be later than date to"`.
7. `summary accepts to in the future`.

### Summary amounts

8. `summary sums only expenses inside the inclusive date range`.
9. `summary sums only amounts converted into the chosen currency, whatever the original currency`.
10. `summary leaves out expenses without a converted amount`.
11. `summary leaves out a category whose expenses in the period are all unconverted`.
12. `summary splits each category into mandatory, non-mandatory, regular, and non-regular amounts`.
13. `summary returns every percentage as a share of the grand total`.
14. `summary totals row has category Total, category_id null, and total_percent 100`.
15. `summary sorts rows by total descending, then by category name`.
16. `summary returns the category name and id on every row`.

### Period cut

17. `summary period starts on the 1st of the first expense's month when the range starts earlier`.
18. `summary period ends today when the range ends in the future`.
19. `summary period keeps a range inside the expense dates as requested`.
20. `summary of a range with no overlap returns no rows, zero totals, and the requested period`.
21. `summary with no expenses at all returns an empty report`.

### Monthly summary

22. `monthlySummary of a full year divides every amount by 12`.
23. `monthlySummary of the current year drops the current month and divides by the complete months`.
24. `monthlySummary of a range starting mid-month starts on the next month`.
25. `monthlySummary counts the first expense's month as complete`.
26. `monthlySummary of a range without a whole month keeps the cut range and counts the months it touches`.
27. `monthlySummary keeps the percentages of the summary`.
28. `monthlySummary returns the narrowed period with months`.
29. `monthlySummary of an empty range returns zero amounts and months 0`.

### Years

30. `years returns [] when there are no expenses`.
31. `years returns distinct years of expenses, newest first, with gaps kept`.
32. `years counts expenses without a converted amount`.

### History

33. `history returns one point per year with total, mandatory, non_mandatory, regular, and non_regular, oldest first`.
34. `history cuts the first year to the first expense's month and the current year to today`.
35. `history returns a year whose expenses are all unconverted with amounts of 0`.
36. `history rejects a currency that is not default`.

### Category history

37. `categoryHistory lists categories with spending in any year, sorted by name`.
38. `categoryHistory returns per year the amount of every listed category under its id`.
39. `categoryHistory returns 0 for a category without spending in a year`.
40. `categoryHistory returns from and to per year like history`.

### Comparison

41. `comparison returns first, second, diff, and diff_percent per category`.
42. `comparison returns first_monthly, second_monthly, monthly_diff, and monthly_diff_percent over whole months`.
43. `comparison of a full year and the current year divides each side by its own months`.
44. `comparison returns 0 for a category missing from one side`.
45. `comparison returns diff_percent 0 when the first side is 0`.
46. `comparison of the same range twice returns diff 0 everywhere`.
47. `comparison sorts rows by category name`.
48. `comparison totals row covers all categories`.
49. `comparison returns each side's cut period and whole-months period`.
50. `comparison reports date issues under first.from and second.to`.

### Performance

51. `every report over 30 years of expenses (about 55,000 rows) returns in under 200 ms` (`tests/performance/`).

### Docs

52. `docs/reports.md` describes the reports (via `document-feature`); `electron/README.md` lists `periods.ts`, `expense-reports.ts`, and the `sum`, `min`, `years` reads.

## Out of scope

- IPC handlers and preload wiring (no `ipc/` yet).
- Renderer: tables, charts, legends, CSV and PNG exports, the pie chart "Other" grouping (more than 10 categories: the first 9 rows of `summary`, the rest summed into `Other`), the current-year fallback when `years()` is empty.
- Counts of unconverted or inexact expenses.
- Income, investment, and capital reports.
