Status: Approved (2026-12-02)

# Plan — Capital Report Page

## Reference

[design-2026-12-02-22-50-capital-report-page.md](../design/design-2026-12-02-22-50-capital-report-page.md)

## Behaviors to test

Backend:

1. the trends have the rows of the net worth, the investments, the liquid cash, and the cash, each with a point per
   year, oldest first → tests/unit/capital-reports/capital-reports.trends.test.ts
2. the growth of a row is from its first whole year above 0 to the latest whole year, and none without two such
   years; the current year is partial → tests/unit/capital-reports/capital-reports.trends.test.ts
3. trends rejects a currency that is not a default one and a range of years out of order →
   tests/unit/capital-reports/capital-reports.validation.test.ts
4. the points of the trends are equal to the years of the history →
   tests/unit/reports-crosscheck/capital.crosscheck.test.ts
5. on 10 years of data trends of all the years answers within 200 ms →
   tests/performance/capital-reports.large.test.ts

Page:

6. opening Capital in Reports shows the Capital Report with the Report Period bar and the tabs Overview, Insights,
   and History → tests/component/layout/App.test.tsx
7. the page asks every call for the period of the header's year and its currency, and the history and the trends for
   the years of the year list → tests/component/pages/CapitalReportPage.test.tsx
8. the bar warns of records without a rate with their count and currencies, its link opens Currencies, it names the
   stocks sold more than held and the stocks without a price, and it names the taxes due deducted only when
   something is due → tests/component/pages/CapitalReportPage.test.tsx
9. a year without data shows the bar and one empty state per tab →
   tests/component/pages/CapitalReportPage.test.tsx
10. a section whose call fails says it could not load while the other sections keep their data →
    tests/component/pages/CapitalReportPage.test.tsx
11. a change of the year or the currency reloads every call, and the refresh pill after changed rates reloads them
    on Refresh → tests/component/pages/CapitalReportPage.test.tsx

Overview:

12. the KPI strip shows Net Worth with its change, Liquid Cash after the taxes due, Investment Portfolio with the
    count of stocks, and Capital Runway of the net worth with its change against the year before →
    tests/component/pages/CapitalReportPage.test.tsx
13. a runway is shown as years with one decimal, and without expenses in the last 12 months the card says so →
    tests/component/pages/CapitalReportPage.test.tsx
14. Capital Composition shows the donut of Investments, Banks, and Cash by default, switches to By Institution and
    to By Currency, and to Ranked Bars → tests/component/pages/CapitalReportPage.test.tsx
15. a slice below zero is not drawn in the composition and is named under it with its amount →
    tests/component/pages/CapitalReportPage.test.tsx
16. Accounts & Cash Balances lists Institution, Account, Currency, Balance, and Share, an account with several
    currencies as Multi-currency, and filters to Banks and to Cash →
    tests/component/pages/CapitalReportPage.test.tsx
17. under the accounts of the filter All a line Taxes Due names the taxes due as a deduction above the Net Total;
    the filters Banks and Cash show the Total only → tests/component/pages/CapitalReportPage.test.tsx
18. an expanded account shows its original currencies with the original balance and the converted amount; Close and
    a change of the filter collapse it → tests/component/pages/CapitalReportPage.test.tsx
19. Export CSV saves capital-accounts-{year}.csv of the shown table in the shown order, and Export PNG of the
    composition names its group → tests/component/pages/CapitalReportPage.test.tsx

Insights:

20. the timeline shows 12 stacked bars of Investments, Banks, and Cash with the change against the month before in
    the tooltip, a month in progress as partial and a future month blank; a bar is not a link →
    tests/component/pages/CapitalReportPage.test.tsx
21. Capital Runway Scenarios shows a card per scenario, Minimum, Current Baseline, and Stress Test, each with its
    badge, and the net passive income per month in its subtitle → tests/component/pages/CapitalReportPage.test.tsx
22. the scenarios switch from Net Worth to Liquid Cash Only, and a scenario the passive income covers shows
    No end → tests/component/pages/CapitalReportPage.test.tsx
23. the view Table lists the scenarios with Passive Coverage and the Passive Boost as a change of the runway, and
    the view Visual Bars shows the bars with their legend → tests/component/pages/CapitalReportPage.test.tsx
24. Export CSV saves capital-runway-scenarios-{year}.csv, and in the view Visual Bars Export PNG takes its place and
    names the capital, the year, and the currency → tests/component/pages/CapitalReportPage.test.tsx
25. Capital Change Attribution shows Start, Cash Flow, Market Gain, and Final of the year, a market loss as Market
    Loss, and the net invested in the tooltip of Cash Flow → tests/component/pages/CapitalReportPage.test.tsx

History:

26. Capital History shows a stacked bar of Investments, Banks, and Cash per year with the selected year highlighted,
    the change of the net worth above a bar, and Net Worth in the tooltip →
    tests/component/pages/CapitalReportPage.test.tsx
27. Trends shows the cards Net Worth, Investment Portfolio, Liquid Cash, and Physical Cash with a rise as favorable;
    a card is not a link → tests/component/pages/CapitalReportPage.test.tsx

Links to Data:

28. View in Data → Balances of an expanded account opens Balances of that account →
    tests/component/pages/CapitalReportPage.test.tsx
29. Balances opened from the report shows the filter of the link and Back to Capital Report, which returns to the
    report at the same tab, year, currency, and scroll position → tests/component/layout/App.test.tsx
30. a write on Balances, or any other navigation, forgets the way back → tests/component/layout/App.test.tsx

Components:

31. RunwayScenarioCard shows the title, the badge, the spending, the coverage, and the two runways, No end for a
    covered scenario, and a runway under a year in months → tests/component/reports/RunwayScenarioCard.test.tsx
32. RunwayBarsChart draws a bar per scenario in two parts on a shared axis with the two runways named, No end for a
    covered scenario, and the legend → tests/component/reports/RunwayBarsChart.test.tsx
    Also in this change, without a test of their own: `trends` in `methods` of `electron/ipc/contract.ts` and its types
    in `electron/services/index.ts`, the new chart colors in `src/styles/chart-colors.ts`, the gallery entries of the new
    and the changed components, `docs/design/user-interface.md`, `docs/reports.md`, and the changelog.

## Out of scope

- A Capital comparison and any change of the Comparison tab.
- Links from a slice of the composition, from a month of the timeline, and from a card of Trends.
- A filter of the accounts by institution or by currency.
- Crypto in the capital.
- Any change of the rules of the capital, of the balances, of the taxes due, and of the runway.
