Status: Approved (2026-12-02)

# Plan — Cash Flow Report Page

## Reference

[design-2026-12-02-22-44-cash-flow-report-page.md](../design/design-2026-12-02-22-44-cash-flow-report-page.md)

## Behaviors to test

Backend:

1. the trends have the rows of the gross income, the taxes, the fees, the net savings, the expenses, the net
   invested, and the liquid cash, each with a point per year, oldest first →
   tests/unit/cash-flow-reports/cash-flow-reports.trends.test.ts
2. the growth of a row is from its first whole year above 0 to the latest whole year, and none without two such
   years; the current year is partial → tests/unit/cash-flow-reports/cash-flow-reports.trends.test.ts
3. trends rejects a currency that is not a default one and a range of years out of order →
   tests/unit/cash-flow-reports/cash-flow-reports.validation.test.ts
4. the points of the trends are equal to the years of the history →
   tests/unit/reports-crosscheck/cash-flow.crosscheck.test.ts
5. on 10 years of data trends of all the years answers within the limit of the history →
   tests/performance/cash-flow-reports.large.test.ts

Menu and page:

6. Reports lists Cash Flow first, and opening it shows the Cash Flow Report with the Report Period bar and the tabs
   Overview, Monthly Breakdown, and History → tests/component/layout/App.test.tsx
7. the page asks every call for the period of the header's year and its currency, and the history and the trends for
   the years of the year list → tests/component/pages/CashFlowReportPage.test.tsx
8. the bar warns of records without a rate with their count and currencies, and its link opens Currencies →
   tests/component/pages/CashFlowReportPage.test.tsx
9. a year without data shows the bar and one empty state per tab →
   tests/component/pages/CashFlowReportPage.test.tsx
10. a section whose call fails says it could not load while the other sections keep their data →
    tests/component/pages/CashFlowReportPage.test.tsx
11. a change of the year or the currency reloads every call, and the refresh pill after changed rates reloads them
    on Refresh → tests/component/pages/CashFlowReportPage.test.tsx

Overview:

12. the KPI strip shows Net Savings with the savings rate and its change as favorable when it rises, Net Invested
    with its percent of the net income and its change, and Cash Flow Structure with Net Income against Taxes & Fees
    and Invested against Liquid Cash → tests/component/pages/CashFlowReportPage.test.tsx
13. the liquid cash is named an estimate from the records → tests/component/pages/CashFlowReportPage.test.tsx
14. Gross Income Breakdown shows the donut of Expenses, Taxes, Fees, Invested, and Liquid Cash with the net income
    and the net savings as a percent of the gross income in its subtitle, and switches to Ranked Bars →
    tests/component/pages/CashFlowReportPage.test.tsx
15. a part below zero is not drawn in the breakdown and is named under it with its amount →
    tests/component/pages/CashFlowReportPage.test.tsx
16. Cash Flow Waterfall shows Gross Income, Taxes, Fees, Net Income, Expenses, and Net Savings of the year, and
    switches to the monthly average of the whole months → tests/component/pages/CashFlowReportPage.test.tsx
17. Export PNG of the breakdown and of the waterfall name the year and the currency, the waterfall also its mode →
    tests/component/pages/CashFlowReportPage.test.tsx

Monthly Breakdown:

18. the timeline shows 12 stacked bars of Expenses, Taxes & Fees, and Net Savings with the average of the gross income and the savings rate
    in the tooltip; a bar is not a link → tests/component/pages/CashFlowReportPage.test.tsx
19. the mode Savings Deployment shows Invested and Liquid Cash with the average of the net savings; a month in
    progress is partial and a future month blank → tests/component/pages/CashFlowReportPage.test.tsx
20. a month with a part below zero draws it below the zero axis on the timeline without a line under it →
    tests/component/pages/CashFlowReportPage.test.tsx
21. Monthly Cash Flow Breakdown lists the months up to the end of the period with Gross Income, Taxes, Fees, Net
    Income, Expenses, Net Savings, Savings Rate, Invested, and Liquid Cash, a month in progress as Partial, and a
    Total row → tests/component/pages/CashFlowReportPage.test.tsx
22. an amount below zero in the table is shown with its minus, and a month without a net income above 0 has no
    savings rate → tests/component/pages/CashFlowReportPage.test.tsx
23. Export CSV saves cash-flow-monthly-{year}.csv with the commissions and the hidden fees as columns of their own →
    tests/component/pages/CashFlowReportPage.test.tsx

History:

24. Cash Flow History shows a stacked bar of the five parts per year with the selected year highlighted, the savings
    rate above a bar, the run-rate of the gross income above a year in progress, and Net Savings and Savings Rate in
    the tooltip → tests/component/pages/CashFlowReportPage.test.tsx
25. Trends shows the cards Gross Income, Taxes, Fees, Net Savings, Expenses, Invested, and Liquid Cash, a rise as
    unfavorable for Taxes, Fees, and Expenses and as favorable for the others; a card is not a link →
    tests/component/pages/CashFlowReportPage.test.tsx

Components:

26. WaterfallChart draws a total from zero and a change from the total before it, each with its label and amount →
    tests/component/reports/WaterfallChart.test.tsx
27. CategorySparklineGrid shows the growth of an item by its own favorable direction when it has one →
    tests/component/reports/CategorySparklineGrid.test.tsx

Also in this change, without a test of their own: `trends` in `methods` of `electron/ipc/contract.ts` and its types
in `electron/services/index.ts`, the new chart colors in `src/styles/chart-colors.ts`, the gallery entries of the new
and the changed components, `docs/design/user-interface.md`, `docs/reports.md`, and the changelog.

## Out of scope

- A Cash Flow comparison and any change of the Comparison tab.
- Links from the report to Data and to other reports.
- Net Invested and Liquid Cash as steps of the waterfall.
- Drawing a part below zero in a donut or ranked bars.
- Any change of the rules of the cash flow and of the reports that own its figures.
