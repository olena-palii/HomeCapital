Status: Approved (2026-12-16)

# Plan — Debts in Reports

Status: Approved (2026-12-16)

## Reference

[design-2026-12-16-17-33-debts-in-reports.md](../design/design-2026-12-16-17-33-debts-in-reports.md)

## Behaviors to test

1. the summary gives You Owe and Owed to You at the end of the period, You Owe equal to the debts of the capital of
   that day → tests/unit/debt-reports/debt-reports.summary.test.ts
2. Debt Progress of a direction gives Repaid of the period and Left at its end, Owed being their sum, with a debt
   from the year before and one opened in it → tests/unit/debt-reports/debt-reports.summary.test.ts
3. a repayment above the rest counts in Repaid whole, Left stays 0, and the percent goes above 100 →
   tests/unit/debt-reports/debt-reports.summary.test.ts
4. amounts are in the report currency: rests at the rate of their day, repayments at the rate of their date, Amount
   and To repay at the rate of the Start; one without a rate counts as 0 and is named in Unconverted →
   tests/unit/debt-reports/debt-reports.currency.test.ts
5. the spotlight gives the debts closed in the period by direction with Difference and its percent, and the open
   ones whose To repay differs from Amount, the largest percent first → tests/unit/debt-reports/debt-reports.spotlight.test.ts
6. a debt closed by hand counts in the spotlight with its fixed To repay, Forgiven for Borrowed and Lent below zero →
   tests/unit/debt-reports/debt-reports.spotlight.test.ts
7. the monthly timeline gives each month the rest at its end, New, and Repaid per direction, future months empty →
   tests/unit/debt-reports/debt-reports.timeline.test.ts
8. Open Debts lists the debts open at the end of the period with what was repaid by then, Overdue by a Deadline before
   that end, nearest Deadline first and none last → tests/unit/debt-reports/debt-reports.lists.test.ts
9. Closed Debts lists the debts closed in the period, by hand or by repayments, newest first →
   tests/unit/debt-reports/debt-reports.lists.test.ts
10. the history gives each year the rest at its end, New, Repaid, and the Difference of the debts closed in it, the
    current year of its period → tests/unit/debt-reports/debt-reports.history.test.ts
11. the trends give You Owe and Borrowed, and Owed to You and Lent only with Lent debts, with growth across whole
    years → tests/unit/debt-reports/debt-reports.trends.test.ts
12. the options are checked as every report checks them → tests/unit/debt-reports/debt-reports.validation.test.ts
13. the attribution adds up to the final net worth when a debt opens and is repaid, its cash flow less the change of
    the debts → tests/unit/capital-reports/capital-reports.attribution.test.ts
14. the capital comparison gives the debts of each side, and its parts by type have no Debts →
    tests/unit/comparison-reports/comparison-reports.capital.test.ts
15. the Debts report, the capital, and the capital comparison give the same debts on the same day, and the steps of
    the attribution add up → tests/unit/reports-crosscheck/debts.crosscheck.test.ts
16. the months of the timeline and the years of the history agree with the summary, and the trends with the history →
    tests/unit/reports-crosscheck/debts.crosscheck.test.ts
17. a Borrowed debt closed for less than its Amount shows Forgiven on Debts → tests/component/pages/DebtsPage.test.tsx
18. Year Comparison shows Debts as a row under Taxes Due only when a side owes →
    tests/component/pages/YearComparisonPage.test.tsx
19. the part Debts of Capital Composition opens the Debts report → tests/component/pages/CapitalReportPage.test.tsx
20. the Debts report shows You Owe, Debt Progress, and the spotlight, and hides the Lent parts without Lent debts →
    tests/component/pages/DebtsReportPage.test.tsx
21. the timeline and the history switch between Borrowed and Lent, the toggle shown only with Lent debts →
    tests/component/pages/DebtsReportPage.test.tsx
22. a row of Open Debts or Closed Debts opens the debt on Data → Debts → tests/component/pages/DebtsReportPage.test.tsx
23. Reports has Debts after Capital and opens the Debts report → tests/component/layout/App.test.tsx

## Out of scope

- Debts in Accounts & Cash Balances, Timeline, History, Runway, and Trends of the Capital report.
- The history of a changed To repay: past years use the value stored now.
- Linking an opening to a debt added by hand, a debt without a transaction, and interest apart from To repay.
- Cross-checks of reports that do not show debts.
