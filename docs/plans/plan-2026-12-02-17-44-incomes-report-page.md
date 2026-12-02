Status: Approved (2026-12-02)

# Plan — Incomes Report Page

## Reference

[design-2026-12-02-17-42-incomes-report-page.md](../design/design-2026-12-02-17-42-incomes-report-page.md)

## Behaviors to test

Menu and page:

1. Reports lists Incomes, and opening it shows the Incomes Report with the Report Period bar and the tabs Overview,
   Insights, and History → tests/component/layout/App.test.tsx
2. the page asks every call for the period of the header's year and its currency, and the histories for the years of
   the year list → tests/component/pages/IncomesReportPage.test.tsx
3. the bar warns of incomes without a rate with their count and currencies, and its link opens Currencies →
   tests/component/pages/IncomesReportPage.test.tsx
4. a year without data shows the bar and one empty state per tab →
   tests/component/pages/IncomesReportPage.test.tsx
5. a section whose call fails says it could not load while the other sections keep their data →
   tests/component/pages/IncomesReportPage.test.tsx
6. a change of the year or the currency reloads every call, and the refresh pill after changed rates reloads them on
   Refresh → tests/component/pages/IncomesReportPage.test.tsx

Overview:

7. the KPI strip shows Total Incomes with its count and its change as favorable when it rises, Monthly Average with
   its divisor, and Income Structure with Active, Passive, the net income, and the expected tax →
   tests/component/pages/IncomesReportPage.test.tsx
8. a partial year shows YTD Total Incomes and the projected full year →
   tests/component/pages/IncomesReportPage.test.tsx
9. Incomes by Category shows the donut by default with Other not interactive, and switches to Ranked Bars →
   tests/component/pages/IncomesReportPage.test.tsx
10. Income Breakdown lists Category, the amount, Share, Active, Passive, Expected Tax, Net Income, and Count with a
    Total row, the dividends as a row, and switches to Monthly Avg →
    tests/component/pages/IncomesReportPage.test.tsx
11. a row below zero shows its amount with an empty share, in the table and in the file; Export CSV saves
    income-breakdown-{year}.csv in the shown order → tests/component/pages/IncomesReportPage.test.tsx
12. a click on a category in Incomes by Category scrolls to its row and expands it: its 12 months, its expected tax
    rate, and its 5 largest incomes, asked once per category → tests/component/pages/IncomesReportPage.test.tsx
13. a row without a rate says Taxes withheld, and the dividends row lists its largest dividends with their tickers
    → tests/component/pages/IncomesReportPage.test.tsx
14. View in Data → Incomes opens the incomes of the category sorted by the converted amount, and View in Data →
    Dividends the dividends → tests/component/pages/IncomesReportPage.test.tsx

Insights:

15. Monthly Income Timeline switches between Active / Passive, Net / Tax, and Total Only, and a click on a month
    opens the incomes of that month → tests/component/pages/IncomesReportPage.test.tsx
16. Passive Income Spotlight shows the total passive income, its share, its monthly average, Dividends against
    Passive incomes, and the largest passive payouts; View passive incomes opens the incomes with Passive: Yes →
    tests/component/pages/IncomesReportPage.test.tsx
17. Income by Original Currency lists the currencies, and a click opens the incomes of that currency; Largest
    Incomes lists the 5 largest records → tests/component/pages/IncomesReportPage.test.tsx

History:

18. Income History switches between Active / Passive and Net / Tax over the years of the year list →
    tests/component/pages/IncomesReportPage.test.tsx
19. Trends shows a card per row and All Passive Income; a category opens its incomes, the dividends card the
    dividends, the passive card the incomes with Passive: Yes → tests/component/pages/IncomesReportPage.test.tsx
20. Export PNG of Incomes by Category saves incomes-by-category-{year}-{currency}.png, and a failed export shows the
    alert → tests/component/pages/IncomesReportPage.test.tsx

The way back:

21. a link of the Incomes Report opens Data → Incomes of the same year with the filter applied, the filter panel
    open, and Back to Incomes Report → tests/component/layout/App.test.tsx
22. Back shows the same report at the scroll position it was left at, with its year and currency →
    tests/component/layout/App.test.tsx
23. a link to the dividends opens Data → Dividends with Back to Incomes Report →
    tests/component/layout/App.test.tsx
24. a write on the opened page, or opening any other page, forgets the way back →
    tests/component/layout/App.test.tsx

Components:

25. KpiStrip lays out the cards it is given; a total card colors a rise by the favorable direction it is told; a
    split card takes the width and the footer it is given → tests/component/reports/KpiStrip.test.tsx
26. TopRecordsCard shows the mark of a record and the empty text it is given →
    tests/component/reports/TopRecordsCard.test.tsx
27. PassiveIncomeSpotlightCard shows its totals, the bar of its two parts, its payouts, and calls onOpenPassive; a
    year without passive income shows its empty state →
    tests/component/reports/PassiveIncomeSpotlightCard.test.tsx
28. CategorySparklineGrid calls onSelect with the key of the clicked card →
    tests/component/reports/CategorySparklineGrid.test.tsx

Moving the Expenses Report to `onOpenData`, to the cards of `KpiStrip`, to `TopRecordsCard`, and to the keys of
`CategorySparklineGrid` is a refactor: `tests/component/pages/ExpensesReportPage.test.tsx`, the tests of the way back
of the Expenses Report in `tests/component/layout/App.test.tsx`, and the suites of those components stay green with
their props renamed, and gain no test but the ones above. `tests/component/reports/TopExpensesCard.test.tsx` becomes
`TopRecordsCard.test.tsx`.

Also in this change, without a test of their own: the new and the changed components in the gallery
(`tests/component/gallery.test.tsx` mounts them), the chart colors, `docs/design/user-interface.md` (6.2 Reports:
Incomes, the menu items, the chart colors, the rule of one `ReportLink`, the roadmap), and the changelog.

## Out of scope

- The Incomes Comparison page.
- Any change of the backend.
- Renaming the Earnings section of the Data tab.
- Editing a tax rate from the report.
- Links to the dividends of a month or of a currency.
- The pages of the other reports and their menu items.
