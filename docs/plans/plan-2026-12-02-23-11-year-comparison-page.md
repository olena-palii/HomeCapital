Status: Approved (2026-12-02)

# Plan — Year Comparison Page

## Reference

[design-2026-12-02-23-10-year-comparison-page.md](../design/design-2026-12-02-23-10-year-comparison-page.md)

## Behaviors to test

Menu and page:

1. the section Comparison of Reports lists Year Comparison alone, and opening it shows the Year Comparison page with
   the two year dropdowns of the header and the tabs Cash Flow, Capital, and Expenses →
   tests/component/layout/App.test.tsx
2. the page asks the cash flow comparison with the period of Year A as the first side, the period of Year B as the
   second, and the currency of the header → tests/component/pages/YearComparisonPage.test.tsx
3. the comparison bar names the two periods above the tabs, warns of records without a rate of either side with
   their count and currencies, and its link opens Currencies → tests/component/pages/YearComparisonPage.test.tsx
4. the warnings under the bar are those of the tab in sight and change with the tab, and the periods stay →
   tests/component/pages/YearComparisonPage.test.tsx
5. a tab asks its own call when it is first opened, and a change of a year or of the currency reloads the open tab
   and the others when they are opened again → tests/component/pages/YearComparisonPage.test.tsx
6. the sections stay out of sight until the first call has answered, and a tab opened later does not hide them
   again → tests/component/pages/YearComparisonPage.test.tsx
7. Year Comparison opened from a data page keeps the data page in sight until the comparison has loaded →
   tests/component/layout/App.test.tsx
8. a click on the menu item of the open Year Comparison does nothing → tests/component/layout/App.test.tsx
9. two years without records show the empty state of each section → tests/component/pages/YearComparisonPage.test.tsx
10. a section whose call fails says it could not load, and the refresh pill after changed rates reloads the page on
    Refresh → tests/component/pages/YearComparisonPage.test.tsx
11. each chart section names under its title what it shows in the modes Amounts and Shares, with the two years of
    the header → tests/component/pages/YearComparisonPage.test.tsx

Cash Flow:

12. the indicators and the table show the difference of a figure with its sign, also when its base is zero →
    tests/component/pages/YearComparisonPage.test.tsx
13. the chart has the two modes Amounts and Shares, and Detailed Comparison Table shows Net Savings →
    tests/component/pages/YearComparisonPage.test.tsx
14. the mode Shares names the gross income as its base and shows the shares with Share Shift in percentage points →
    tests/component/pages/YearComparisonPage.test.tsx
15. Export PNG and Export CSV of the cash flow name the mode and the two years → tests/component/pages/YearComparisonPage.test.tsx

Capital:

16. the tab shows the Net Worth indicator, and Capital Runway shows the runway of the net worth of each year, with
    `No expenses in the last 12 months` for a year without one → tests/component/pages/YearComparisonPage.test.tsx
17. Capital Comparison Table shows Taxes Due as negative amounts in red without a difference, in the footer above
    Net Worth also when the rows are sorted → tests/component/pages/YearComparisonPage.test.tsx
18. the group By Currency shows a row per currency → tests/component/pages/YearComparisonPage.test.tsx
19. Export PNG of the capital names its group and its view, and Export CSV its group → tests/component/pages/YearComparisonPage.test.tsx
20. the tab shows the portfolio warnings of both years, stocks sold more than held and stocks without a price, each
    line naming its year, and no box without warnings → tests/component/pages/YearComparisonPage.test.tsx

Expenses:

21. the tab shows the indicators Mandatory, Regular, and Subscriptions, and the section Biggest Movers with an arrow
    per category for the 10 largest changes → tests/component/pages/YearComparisonPage.test.tsx
22. the mode Shares titles the section Expense Share Shift and shows Other of the share shift list →
    tests/component/pages/YearComparisonPage.test.tsx
23. Export PNG and Export CSV of the expenses name the mode and the two years → tests/component/pages/YearComparisonPage.test.tsx
24. Other of the expenses has the color of the donut Other slice in the arrows and in the shares →
    tests/component/pages/YearComparisonPage.test.tsx

Components:

25. ComparisonCard shows the value of each year and the difference in the color of its direction, the no-change
    style for a difference of zero without a percent, and a preformatted difference →
    tests/component/reports/ComparisonCard.test.tsx
26. PairedBarsChart draws a row per group: a hollow dot at Year A and an arrow to Year B in the color of the group,
    with the difference in the color of its direction and the two values in the tooltip; points the arrow right for
    a rise and left for a fall, with its tip at the value of Year B; draws a dot alone for equal values; keeps a
    small change readable with the dot 24 px before the tip; places a value below zero left of the zero line; starts
    the scale at zero without a zero line when no value is below zero; takes the favorable direction of the chart
    for a group without its own; draws a group without a color in the color of the Other part of the charts →
    tests/component/reports/PairedBarsChart.test.tsx
27. ShareShiftChart draws one stacked bar per year with the parts as shares, and the shares of a year in the
    tooltip → tests/component/reports/ShareShiftChart.test.tsx
28. ComparisonBar shows the two periods, the warning of each side with the link to Currencies, and the extra
    content under the bar → tests/component/reports/ComparisonBar.test.tsx
29. ReportTable shows a difference column with the color and the sign of its direction, a share shift column in
    percentage points without a color, and the footer rows above the Total row; a file has differences and share
    shifts with their sign → tests/component/reports/ReportTable.test.tsx
30. ReportTable returns the rows to the order they were given in on a third click on a sorted column, with the Total
    and footer rows in place; a click on another column starts the cycle of that column; a page that controls the
    sort is told that the third click leaves no sort → tests/component/reports/ReportTable.test.tsx
31. a third click on a sorted column of Expense Breakdown returns the default order, in the table and in the file →
    tests/component/pages/ExpensesReportPage.test.tsx

Also in this change, without a test of their own: `comparisonYears` in `src/pages/reports/years.ts`, the removal of
the four old comparison ids from `src/layout/menu.ts`, the gallery entries of the new and the changed components,
`docs/design/user-interface.md`, and the changelog.

## Out of scope

- A comparison of the incomes, of the taxes and fees, and of the investments.
- A comparison of more than two periods and of periods that are not years of the year list.
- Links from the page to Data and to the reports.
- Any change of the backend of the comparisons.
