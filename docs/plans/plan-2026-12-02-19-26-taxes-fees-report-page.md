Status: Approved (2026-12-02)

# Plan — Taxes & Fees Report Page

## Reference

[design-2026-12-02-19-19-taxes-fees-report-page.md](../design/design-2026-12-02-19-19-taxes-fees-report-page.md)

## Behaviors to test

Backend:

1. the bank commissions give the average per month of the whole months of the period, of the commissions of the
   types banking and atm and of the hidden fees, with the whole months →
   tests/unit/tax-fee-reports/tax-fee-reports.bank-commissions.test.ts
2. the trends have a row of all the taxes, a row per tax type with something in the range, the commissions, and the
   hidden fees, each with a point per year, oldest first → tests/unit/tax-fee-reports/tax-fee-reports.trends.test.ts
3. the growth of a row is from its first whole year above 0 to the latest whole year, and none without two such
   years; the current year is partial → tests/unit/tax-fee-reports/tax-fee-reports.trends.test.ts
4. trends rejects a currency that is not a default one and a range of years out of order →
   tests/unit/tax-fee-reports/tax-fee-reports.validation.test.ts
5. the points of the trends are equal to the years of the history →
   tests/unit/reports-crosscheck/taxes-fees.crosscheck.test.ts
6. on 10 years of data trends of all the years answers within 200 ms →
   tests/performance/tax-fee-reports.large.test.ts

Menu and page:

7. Reports lists Taxes & Fees after Incomes, and opening it shows the Taxes & Fees Report with the Report Period
   bar and the tabs Overview, Insights, and History → tests/component/layout/App.test.tsx
8. the page asks every call for the period of the header's year and its currency, and the history and the trends for
   the years of the year list → tests/component/pages/TaxesFeesReportPage.test.tsx
9. the bar names the tax year and warns of records without a rate with their count and currencies, and its link
   opens Currencies → tests/component/pages/TaxesFeesReportPage.test.tsx
10. a year without data shows the bar and one empty state per tab →
    tests/component/pages/TaxesFeesReportPage.test.tsx
11. a section whose call fails says it could not load while the other sections keep their data →
    tests/component/pages/TaxesFeesReportPage.test.tsx
12. a change of the year or the currency reloads every call, and the refresh pill after changed rates reloads them
    on Refresh → tests/component/pages/TaxesFeesReportPage.test.tsx

Overview:

13. the KPI strip shows Taxes & Fees with its percent of all incomes and its change as unfavorable when it rises,
    Taxes Due with paid of expected, and Burden Structure with Taxes against Fees and Direct against Withheld →
    tests/component/pages/TaxesFeesReportPage.test.tsx
14. a tax year with nothing due shows Settled →
    tests/component/pages/TaxesFeesReportPage.test.tsx
15. Taxes & Fees Composition shows the donut of the taxes by type by default, switches to Taxes Due with only the
    categories with something due, to Fees with the hidden fees as a type, and to Ranked Bars →
    tests/component/pages/TaxesFeesReportPage.test.tsx
16. the breakdown of the taxes lists Tax Type, Total, Share, Direct, Withheld, and Count with a Total row; a type
    below zero shows its amount with an empty share → tests/component/pages/TaxesFeesReportPage.test.tsx
17. the breakdown of the taxes due lists Income Category, Gross Income, Expected Rate, Expected Tax, Paid, and Taxes
    Due with a Total row, and Settled for a category with nothing due →
    tests/component/pages/TaxesFeesReportPage.test.tsx
18. the breakdown of the fees lists Fee Type, Source, Total, Share, and Count with a Total row, the hidden fees with
    the source Transfers → tests/component/pages/TaxesFeesReportPage.test.tsx
19. a click on a part of the composition switches the breakdown to its group, scrolls to its row, and expands it →
    tests/component/pages/TaxesFeesReportPage.test.tsx
20. an expanded tax type shows its countries with amount and share, an expanded category the bar of paid against
    expected, and an expanded fee type its institutions with amount, share, and count; Close collapses it →
    tests/component/pages/TaxesFeesReportPage.test.tsx
21. Export CSV saves taxes-fees-{group}-{year}.csv of the shown table in the shown order, and Export PNG of the
    composition names its group → tests/component/pages/TaxesFeesReportPage.test.tsx

Insights:

22. the timeline shows 12 bars of Taxes against Fees with the average of the burden, and switches to By Tax Type and
    to Direct / Withheld with the average of the taxes; a bar is not a link →
    tests/component/pages/TaxesFeesReportPage.test.tsx
23. Taxes by Country and Commissions by Type list their rows with share and count, the country by its name from the
    catalog, and the taxes without a country as one non-clickable row (`No country`) →
    tests/component/pages/TaxesFeesReportPage.test.tsx
24. Bank Commissions Spotlight shows the total, the monthly average, Banking & ATM against Hidden Fee, the
    institutions with their commissions and hidden fees, the 5 largest hidden fees, and the count of the transfers
    in its subtitle; without bank commissions and hidden fees it says so →
    tests/component/pages/TaxesFeesReportPage.test.tsx
25. Largest Taxes and Largest Commissions list their 5 largest records, each with its own empty text →
    tests/component/pages/TaxesFeesReportPage.test.tsx

History:

26. Taxes & Fees History shows a bar per year with the selected year highlighted, the effective tax rate above a
    whole year, the run-rate above a year in progress, and switches to By Tax Type →
    tests/component/pages/TaxesFeesReportPage.test.tsx
27. Trends shows a card per row of the trends with its growth as unfavorable when it rises, labeled with the years
    the growth compares; a card is not a link → tests/component/pages/TaxesFeesReportPage.test.tsx

Links to Data:

28. View in Data → Taxes of a tax type opens Taxes of that type, and a click on a country opens Taxes of that
    country → tests/component/pages/TaxesFeesReportPage.test.tsx
29. View in Data → Taxes of a category of the taxes due opens Taxes by tax year, and Edit Expected Rate opens Income
    Categories → tests/component/pages/TaxesFeesReportPage.test.tsx
30. View in Data → Commissions of a fee type opens Commissions of that type, and of the spotlight the types Banking
    and ATM; View in Data → Transfers opens Transfers with both sides →
    tests/component/pages/TaxesFeesReportPage.test.tsx
31. the links of Largest Taxes and Largest Commissions open their pages sorted by amount, largest first →
    tests/component/pages/TaxesFeesReportPage.test.tsx
32. a page of Data opened from the report shows the filters of the link and Back to Taxes & Fees Report, which
    returns to the report at the same tab, year, currency, and scroll position →
    tests/component/layout/App.test.tsx
33. a write on the opened page, or any other navigation, forgets the way back → tests/component/layout/App.test.tsx

Components:

34. BankCommissionsSpotlightCard shows its totals, its bar, its institutions, and its largest hidden fees, and calls
    onOpenCommissions and onOpenTransfers from its two links →
    tests/component/reports/BankCommissionsSpotlightCard.test.tsx
35. ReportPeriodBar shows an extra note when one is given → tests/component/reports/ReportPeriodBar.test.tsx

Also in this change, without a test of their own: `trends` in `methods` of `electron/ipc/contract.ts` and its types
in `electron/services/index.ts`, the new chart colors in `src/styles/chart-colors.ts`, the gallery entries of the new
and the changed components, `docs/design/user-interface.md`, `docs/reports.md`, and the changelog.

## Out of scope

- A Taxes & Fees comparison and any change of the Comparison tab.
- A filter of Transfers by hidden fee.
- Links from a month of the timeline and from a card of Trends.
- The `investment` flag of the commissions and the commissions of investing.
- Any change of the rules of the taxes, of the fees, and of the taxes due.
