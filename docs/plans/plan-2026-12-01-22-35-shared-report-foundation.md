Status: Approved (2026-12-01)

# Plan — Shared Report Foundation

## Reference

[design-2026-12-01-22-29-shared-report-foundation.md](../design/design-2026-12-01-22-29-shared-report-foundation.md)

## Behaviors to test

Taxes due:

1. the taxes due of a year are the expected taxes of its incomes: the gross of a category, with the External charges
   linked to its incomes, times its rate → tests/unit/taxes-due/taxes-due.test.ts
2. a category without a rate, or with a rate of 0, is left out; a rate of an earlier year holds for the year asked →
   tests/unit/taxes-due/taxes-due.test.ts
3. the gross of a category is of the calendar year only and lowered by its refunds →
   tests/unit/taxes-due/taxes-due.test.ts
4. the taxes linked to an income count up to its expected taxes, the rest is lost and not passed to another income;
   no tax above 0 counts against a refund income and a tax return lowers what was paid; what counts for a category is
   never below 0 and never above its expected taxes → tests/unit/taxes-due/taxes-due.test.ts
5. direct taxes of the tax year, by the year they are for and not by their date, returns with their sign, are shared
   among the categories by what is left of each; a category takes no more than what is left, and the rows add up to
   the totals → tests/unit/taxes-due/taxes-due.test.ts
6. a tax linked to a dividend, an investment, or a transfer, a withholding tax linked to nothing, and a commission
   are not paid taxes → tests/unit/taxes-due/taxes-due.test.ts
7. categories come by expected taxes, largest first, then by name → tests/unit/taxes-due/taxes-due.test.ts
8. from May 1 of the year after the tax year the year is settled and nothing is due →
   tests/unit/taxes-due/taxes-due.test.ts
9. an income, an External charge, a linked tax, or a direct tax without a rate counts as 0 and is named in
   unconverted once, also an External tax that is both → tests/unit/taxes-due/taxes-due.test.ts

Periods and report helpers:

10. trailingWholeMonths ends on a month end as given and otherwise on the month before, across a year and a leap
    February → tests/unit/core/periods.trailing.test.ts
11. yearBounds, isPartialYear, and previousCalendarYear of a whole year, a partial year, and a period across years →
    tests/unit/core/periods.years.test.ts
12. yoyWithRunRate compares a partial year by its run-rate and a whole year by its total, and has no change against
    a previous year not above 0 → tests/unit/core/reports.yoy.test.ts
13. foldTopN keeps a list within the limit as is and folds the rest of a longer one into the last item →
    tests/unit/core/reports.fold.test.ts
14. summarizeRateQuality counts the matches, the exact percent, and the currencies without a rate, A to Z →
    tests/unit/core/reports.rate-quality.test.ts
15. runwayFromMonthly gives years and months, none without expenses, and zeros without capital →
    tests/unit/core/reports.runway.test.ts

Expenses:

16. trailingMonthlyAverage is the spending of the last 12 whole months and its average per month, for another number
    of months too → tests/unit/reports/reports.trailing.test.ts
17. trailingMonthlyAverage names the expenses without a rate, and rejects a currency that is not default and a day
    that is not a date → tests/unit/reports/reports.trailing.test.ts

Fees:

18. externalAdjustments of incomes sums the External commissions and taxes linked to each, converted at their own
    dates; a record without one is not in the map → tests/unit/fees/fees.external-adjustments.test.ts
19. an External fee below zero, a fee on an account, and a fee of another record are not in an adjustment →
    tests/unit/fees/fees.external-adjustments.test.ts
20. an External charge without a rate counts as 0 and is named in unconverted; dividends are adjusted as incomes →
    tests/unit/fees/fees.external-adjustments.test.ts
21. linkedTaxes sums the taxes linked to each income, External or on an account, returns with their sign, converted
    at their own dates; a commission and a tax of another record are not in it, and a record without one is not in
    the map → tests/unit/fees/fees.linked-taxes.test.ts
22. a linked tax without a rate counts as 0 and is named in unconverted; dividends are read as incomes →
    tests/unit/fees/fees.linked-taxes.test.ts
23. linkedCharges gives the External adjustments and the linked taxes in one read, a fee without a rate named once →
    tests/unit/fees/fees.linked-taxes.test.ts
24. transferHiddenFees lists the losses of the transfers received in the period, converted at the received date, each
    with the institution and the account that received → tests/unit/fees/fees.hidden-period.test.ts
25. a transfer that received more than the rate gives, one with a difference of nothing, one with one side, and a
    crypto transfer are left out → tests/unit/fees/fees.hidden-period.test.ts
26. an External charge linked to a transfer lowers its hidden fee, and a transfer sent before the period and received
    in it counts → tests/unit/fees/fees.hidden-period.test.ts
27. a hidden fee without a rate into the report currency counts as 0 and is named in unconverted →
    tests/unit/fees/fees.hidden-period.test.ts

Portfolio, average cost:

28. a snapshot holds a bought stock with its quantity, cost, and average cost →
    tests/unit/portfolio/portfolio.average-cost.test.ts
29. a second buy at another price moves the average, and a sale takes its share of the cost and leaves the average →
    tests/unit/portfolio/portfolio.average-cost.test.ts
30. a position sold out is closed and not in a snapshot, and a later buy starts a new average →
    tests/unit/portfolio/portfolio.average-cost.test.ts
31. a buy and a sale of one day count the buy first; an investment after the day is not counted →
    tests/unit/portfolio/portfolio.average-cost.test.ts
32. a sale of more than is held sells what is held and names the rest in oversold →
    tests/unit/portfolio/portfolio.average-cost.test.ts
33. with every broker the buys of all brokers are one pool; with one broker only its investments count →
    tests/unit/portfolio/portfolio.average-cost.test.ts
34. a trade without a rate counts as 0 and is named in unconverted →
    tests/unit/portfolio/portfolio.average-cost.test.ts

Portfolio, valuation:

35. a position is valued at the latest close on or before the day, converted from the trading currency of the stock,
    and carries the day of that close → tests/unit/portfolio/portfolio.valuation.test.ts
36. a position worth less than its cost has an unrealized loss → tests/unit/portfolio/portfolio.valuation.test.ts
37. a position without a close, of an unverified stock without a close, of a stock without a trading currency, or
    without a rate is worth 0 and named in missing_prices with its reason →
    tests/unit/portfolio/portfolio.valuation.test.ts
38. an unverified stock with a close entered by hand is valued → tests/unit/portfolio/portfolio.valuation.test.ts

Portfolio, gains:

39. the realized gain of a sale is its converted proceeds less its share of the cost →
    tests/unit/portfolio/portfolio.gains.test.ts
40. a realized gain splits into the part of the price and the part of the rate, as the example of the design →
    tests/unit/portfolio/portfolio.gains.test.ts
41. an unrealized gain splits the same way at the rate of the valuation day →
    tests/unit/portfolio/portfolio.gains.test.ts
42. the parts are null when the trades of a position are in two currencies, and the gain is still given →
    tests/unit/portfolio/portfolio.gains.test.ts
43. commissions linked to a trade change no cost and no gain → tests/unit/portfolio/portfolio.gains.test.ts

Portfolio, period and all time:

44. a period has the totals of the day before it and of its last day, its buys, its sales, and the net added, below
    zero when more was sold → tests/unit/portfolio/portfolio.period.test.ts
45. the realized gain of a period is of its sales only, with the cost of buys made before it →
    tests/unit/portfolio/portfolio.period.test.ts
46. a period counts its trades in total and by broker → tests/unit/portfolio/portfolio.period.test.ts
47. a period has the cost and the value of the end of each month, the last one of its last day →
    tests/unit/portfolio/portfolio.period.test.ts
48. all time lists open and closed positions by ticker with what was invested, received, and gained →
    tests/unit/portfolio/portfolio.all-time.test.ts

Performance:

49. on 10 years of data each shared calculation answers within 200 ms: periodSummary of a year, allTime,
    transferHiddenFees of a year, forTaxYear, externalAdjustments of the incomes of a year, trailingMonthlyAverage →
    tests/performance/report-foundation.large.test.ts

The move of the report options, `RateMatchCounts`, the year-over-year, the folding, and the rate quality out of
`ExpenseReportService` into `core` is a refactor: every suite of `tests/unit/reports` stays green and gains no test
but `reports.trailing.test.ts`, and `tests/performance/reports.large.test.ts` keeps its limit. Reading the fees of
many transfers at once keeps `tests/unit/fees/fees.hidden.test.ts` green.

Also in this change, without a test of their own: `taxesDue` and `portfolio` in `createServices`,
`electron/README.md`, `docs/reports.md`, `docs/fees.md`, `docs/taxes.md`, `docs/investments.md`, the architecture
map, and the changelog.

## Out of scope

- The six report pages, their report services, and any IPC method.
- Splits of stocks.
- Taxes due of dividends and of the gains of sold stocks.
- Whole amounts in the expected taxes of the Incomes page.
- Cost by lots (FIFO).
