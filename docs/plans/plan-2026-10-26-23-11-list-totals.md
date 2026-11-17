Status: Approved (2026-10-26)

# Plan: Totals on data pages

Status: Approved (2026-10-26)

## Reference

[design-2026-10-26-23-11-list-totals.md](../design/design-2026-10-26-23-11-list-totals.md)

## Behaviors to test

Expenses is the only convertible domain; the summary lives in `ConvertedService`, so a new convertible domain gets it without changes.

Expense list summary (`tests/unit/expenses/expenses.totals.test.ts`), services from `createServices(memoryDb(), fakeClient, now)`:

1. list in a default currency returns the sum of the converted amounts of the matching expenses, the currency, and 0 unconverted.
2. the summary covers every matching expense, not only the current page.
3. the summary follows the date range, the filters, and the search.
4. the summary does not change with the sort.
5. an expense converted with a nearest rate counts in the total.
6. an expense without a rate is left out of the total and counted as unconverted.
7. the summary is 0 with 0 unconverted when nothing matches.
8. list in a currency that is not default returns 0 with every matching expense unconverted.
9. list without a currency returns no summary.

## Also in this commit

- Performance test (`tests/performance/expenses.large.test.ts`): the list tests in a currency also check the summary of all 55,000 rows.
- Docs: `docs/expenses.md` "List and browse" gains the summary rules.

## Out of scope

- The total block in the interface: Release 4.
