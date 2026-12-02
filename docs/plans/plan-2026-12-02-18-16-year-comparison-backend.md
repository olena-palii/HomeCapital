Status: Approved (2026-12-02)

# Plan — Year Comparison Backend

## Reference

[design-2026-12-02-18-14-year-comparison-backend.md](../design/design-2026-12-02-18-14-year-comparison-backend.md)

## Behaviors to test

Cash flow:

1. the cash flow comparison has the rows gross income, taxes, fees, expenses, net invested, net savings, and liquid
   cash, each with the totals of the two periods and their change in amount and percent →
   tests/unit/comparison-reports/comparison-reports.cash-flow.test.ts
2. a change from a value that is not above zero has no percent →
   tests/unit/comparison-reports/comparison-reports.cash-flow.test.ts
3. the average per month of a side is of its whole months only, with its change; a side without a whole month is
   averaged over itself and the months it touches, and each side gives its range and its whole months →
   tests/unit/comparison-reports/comparison-reports.cash-flow.test.ts
4. the shares of expenses, taxes, fees, net invested, and liquid cash of each side add up to 100, with their shift
   in percentage points → tests/unit/comparison-reports/comparison-reports.cash-flow.test.ts
5. a part that is not above zero has no share and no shift, and the other parts share what is above zero →
   tests/unit/comparison-reports/comparison-reports.cash-flow.test.ts
6. what has no rate counts as 0 and is named for its side →
   tests/unit/comparison-reports/comparison-reports.cash-flow.test.ts

Capital on a day:

7. on gives the capital of a day with its composition by type, by institution, and by currency, its monthly
   expenses, and its runway → tests/unit/capital-reports/capital-reports.on.test.ts

Capital:

8. the capital of a side is of the last day of its period: the net worth, the liquid cash, the investments, and the
   taxes due, each with its change → tests/unit/comparison-reports/comparison-reports.capital.test.ts
9. the runway of the net worth and of the liquid cash of each side has its change in months; a side without
   expenses has no runway and the change is none → tests/unit/comparison-reports/comparison-reports.capital.test.ts
10. the rows by type are investments, banks, and cash before taxes, with their shares of the capital before taxes
    and the shift → tests/unit/comparison-reports/comparison-reports.capital.test.ts
11. the rows by currency have every currency either side holds, largest first by both sides together; a currency
    one side lacks is 0 there → tests/unit/comparison-reports/comparison-reports.capital.test.ts
12. the warnings of the portfolio and what has no rate are given per side →
    tests/unit/comparison-reports/comparison-reports.capital.test.ts

Expenses:

13. the expenses comparison gives the mandatory, the regular, and the subscription expenses of each side with their
    difference → tests/unit/reports/reports.comparison.test.ts
14. every row has the share of its category in the total of each side and their shift →
    tests/unit/reports/reports.comparison.test.ts
15. with more than 10 categories the share shift list has the 9 categories with the largest amounts of both sides
    together, largest first, and Other with the sum and the number of the rest →
    tests/unit/reports/reports.comparison.test.ts
16. with 10 categories or fewer the share shift list has every category and no Other →
    tests/unit/reports/reports.comparison.test.ts

Options:

17. cashFlow and capital reject a currency that is not a default one, a date that is not a day, and a range out of
    order, those of a range under `first.` or `second.` →
    tests/unit/comparison-reports/comparison-reports.validation.test.ts

Cross-check:

18. each side of the cash flow comparison is equal to the summary of the Cash Flow report of that period →
    tests/unit/reports-crosscheck/comparison.crosscheck.test.ts
19. each side of the capital comparison is equal to the end of the summary of the Capital report of that period,
    with its composition and its runway → tests/unit/reports-crosscheck/comparison.crosscheck.test.ts
20. the expenses row of the cash flow comparison is equal to the total of the expenses comparison, in totals and in
    averages per month → tests/unit/reports-crosscheck/comparison.crosscheck.test.ts

Performance:

21. on 10 years of data (30 accounts with a balance every month, 5,000 investments with daily prices, 20,000
    incomes, 50,000 expenses) cashFlow, capital, and the expenses comparison of two years answer within 200 ms →
    tests/performance/comparison-reports.large.test.ts

Also in this change, without a test of their own: `change` and `shareShift` in `core/reports.ts` with the capital
report moved onto them, `summary` of the capital report built on `on`,
`PortfolioValuationService.snapshotWithBrokers` read by `on`, `comparisonReports` in `createServices`, its
types in `electron/services/index.ts`, its two methods in `methods` of `electron/ipc/contract.ts`,
`docs/reports.md`, the architecture map, and the changelog.

## Out of scope

- The Year Comparison page and which changes it colors as good or bad.
- A comparison of the incomes, of the taxes and fees, and of the investments.
- A comparison of the capital by institution.
- Any change of the rules of the cash flow, of the capital, and of the existing columns of the expenses comparison.
- A comparison of more than two periods.
