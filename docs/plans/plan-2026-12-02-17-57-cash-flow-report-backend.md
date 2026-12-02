Status: Approved (2026-12-02)

# Plan — Cash Flow Report Backend

Status: Approved (2026-12-02)

## Reference

[design-2026-12-02-17-54-cash-flow-report-backend.md](../design/design-2026-12-02-17-54-cash-flow-report-backend.md)

## Behaviors to test

The owners:

1. linkedCharges names, by record, the original currency of every fee linked to it without a rate, an External tax
   once → tests/unit/fees/fees.linked-taxes.test.ts
2. totals of the incomes names the incomes and the dividends without a rate apart from the fees linked to them →
   tests/unit/income-reports/income-reports.totals-by.test.ts
3. totals of the investments names the trades without a rate apart from the fees of investing →
   tests/unit/investment-reports/investment-reports.totals-by.test.ts
4. totals of the expenses gives the spending of a period, refunds with their sign, and names the expenses without a
   rate → tests/unit/reports/reports.totals.test.ts
5. totalsBy of the expenses splits a period by month and by year, only where there are expenses, and adds up to
   totals → tests/unit/reports/reports.totals.test.ts
6. totalsBy of the incomes splits a period by month and by year, the fees without a rate with the record they are
   linked to, and adds up to totals →
   tests/unit/income-reports/income-reports.totals-by.test.ts
7. totalsBy of the taxes and fees splits a period by month and by year, a hidden fee by its received date, and adds
   up to totals → tests/unit/tax-fee-reports/tax-fee-reports.totals-by.test.ts
8. totalsBy of the investments splits a period by month and by year and adds up to totals →
   tests/unit/investment-reports/investment-reports.totals-by.test.ts

Summary:

9. the summary has the gross income, the taxes, the fees, and the net income: the gross less the taxes and the fees
   → tests/unit/cash-flow-reports/cash-flow-reports.summary.test.ts
10. the net savings are the net income less the expenses, and the liquid cash the net savings less the net invested
    → tests/unit/cash-flow-reports/cash-flow-reports.summary.test.ts
11. the fees are the commissions plus the hidden fees, each given too; an External fee is in the gross income and in
    its figure, so it is subtracted once → tests/unit/cash-flow-reports/cash-flow-reports.summary.test.ts
12. the savings rate and the invested rate are of the net income, and null when it is not above 0 →
    tests/unit/cash-flow-reports/cash-flow-reports.summary.test.ts
13. the breakdown has expenses, net invested, taxes, fees, and liquid cash, largest first, adding up to the gross
    income, each with its percent of it → tests/unit/cash-flow-reports/cash-flow-reports.summary.test.ts
14. more sold than bought gives a net invested below zero, and more invested than saved a liquid cash below zero;
    a part not above zero has no percent, and no part has one without a gross income above 0 →
    tests/unit/cash-flow-reports/cash-flow-reports.summary.test.ts
15. the monthly average has every figure of the whole months divided by their number →
    tests/unit/cash-flow-reports/cash-flow-reports.summary.test.ts
16. the net savings and the net invested are compared with the year before, a partial year by its run-rate →
    tests/unit/cash-flow-reports/cash-flow-reports.summary.test.ts
17. unconverted names each record without a rate once: the incomes and the dividends, every tax, commission, and
    hidden fee, the expenses, and the trades; an External tax of an income and a fee of investing are named once →
    tests/unit/cash-flow-reports/cash-flow-reports.summary.test.ts

Timeline:

18. the timeline always has 12 months, each with every figure and its savings rate, a month without records as
    zeros, and the totals of the period → tests/unit/cash-flow-reports/cash-flow-reports.timeline.test.ts
19. a month the period cuts is partial and a month after it is still to come; the averages of the gross income and
    of the net savings are of the whole months → tests/unit/cash-flow-reports/cash-flow-reports.timeline.test.ts

History:

20. the history has one point per year of the range, oldest first, with every figure, the savings rate, and the
    change of the net savings against the year before; a year without records is a point of zeros →
    tests/unit/cash-flow-reports/cash-flow-reports.history.test.ts
21. the current year is partial up to the current period and has the run-rate of its gross income →
    tests/unit/cash-flow-reports/cash-flow-reports.history.test.ts

Options:

22. every method rejects a currency that is not a default one, a date that is not a day, and a period out of order;
    the history rejects a range of years out of order; each under its field →
    tests/unit/cash-flow-reports/cash-flow-reports.validation.test.ts

Totals and cross-check:

23. totals gives every figure of a period, equal to the summary of that period →
    tests/unit/reports-crosscheck/cash-flow.crosscheck.test.ts
24. for a year the gross income is equal to that of the income report, the taxes and the fees to those of the taxes
    and fees report, the expenses to those of the expense report, and the net invested to that of the investment
    report → tests/unit/reports-crosscheck/cash-flow.crosscheck.test.ts
25. every month of the timeline is equal to the same month of the timelines of the four reports, and the months add
    up to the summary → tests/unit/reports-crosscheck/cash-flow.crosscheck.test.ts
26. every year of the history is equal to the summary of that year →
    tests/unit/reports-crosscheck/cash-flow.crosscheck.test.ts

Performance:

27. on 10 years of data of every kind (20,000 incomes, 5,000 dividends, 50,000 expenses, 10,000 taxes, 10,000
    commissions, 5,000 transfers, 5,000 investments) summary, monthlyTimeline, and totals of a year answer within
    200 ms, and history of all the years within 400 ms: it adds up four reports over 10 years →
    tests/performance/cash-flow-reports.large.test.ts

Also in this change, without a test of their own: `cashFlowReports` in `createServices`, its types in
`electron/services/index.ts`, its three methods in `methods` of `electron/ipc/contract.ts`, the rule of `totals` and
`totalsBy` in `electron/README.md`, `docs/reports.md`, the architecture map, and the changelog.

## Out of scope

- The Cash Flow page and any other change of the renderer.
- Balances of accounts, and liquid cash from them: that is the Capital report.
- Crypto, and transfers between own accounts.
- Any change of what an owner counts in its figures.
