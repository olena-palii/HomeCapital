Status: Approved (2026-12-02)

# Plan — Investments Report Page

## Reference

[design-2026-12-02-21-24-investments-report-page.md](../design/design-2026-12-02-21-24-investments-report-page.md)

## Behaviors to test

Backend:

1. the trends have the rows of the market value, the cost basis, the dividends, and the commissions, each with a
   point per year, oldest first → tests/unit/investment-reports/investment-reports.trends.test.ts
2. the growth of a row is from its first whole year above 0 to the latest whole year, and none without two such
   years; the current year is partial → tests/unit/investment-reports/investment-reports.trends.test.ts
3. trends rejects a currency that is not a default one and a range of years out of order →
   tests/unit/investment-reports/investment-reports.validation.test.ts
4. the points of the trends are equal to the years of the history →
   tests/unit/reports-crosscheck/investments.crosscheck.test.ts
5. on 10 years of data trends of all the years answers within 200 ms →
   tests/performance/investment-reports.large.test.ts

Page:

6. opening Investments in Reports shows the Investments Report with the Report Period bar and the tabs Overview,
   Insights, History, and All-Time → tests/component/layout/App.test.tsx
7. the page asks every call for the period of the header's year and its currency, the history and the trends for
   the years of the year list, and the all-time table for the last day of the period →
   tests/component/pages/InvestmentsReportPage.test.tsx
8. the bar warns of records without a rate with their count and currencies, its link opens Currencies, and it names
   the stocks sold more than held and the stocks without a price →
   tests/component/pages/InvestmentsReportPage.test.tsx
9. a year without data shows the bar and one empty state per tab →
   tests/component/pages/InvestmentsReportPage.test.tsx
10. a section whose call fails says it could not load while the other sections keep their data →
    tests/component/pages/InvestmentsReportPage.test.tsx
11. a change of the year or the currency reloads every call, and the refresh pill after changed rates reloads them
    on Refresh → tests/component/pages/InvestmentsReportPage.test.tsx

Overview:

12. the KPI strip shows Portfolio Value with its change and the market gain of the period, Net Dividends with the
    gross and its change against the year before, and Portfolio Structure with Cost Basis against Unrealized Gain,
    the return, and what was added in the year → tests/component/pages/InvestmentsReportPage.test.tsx
13. a portfolio at a loss shows Market Value against Unrealized Loss and the negative Return % →
    tests/component/pages/InvestmentsReportPage.test.tsx
14. Portfolio Allocation shows the donut of the asset classes by default, switches to Stock and to Broker with a
    call of the holdings per group, and to Ranked Bars → tests/component/pages/InvestmentsReportPage.test.tsx
15. Holdings Breakdown lists the group, Cost Basis, Market Value, Weight, Unrealized Gain, Return %, and Dividends
    with a Total row, and Quantity only by Stock → tests/component/pages/InvestmentsReportPage.test.tsx
16. by Broker the breakdown says that the cost and the gains of the rows do not add up to the total →
    tests/component/pages/InvestmentsReportPage.test.tsx
17. a click on a part of the allocation switches the breakdown to its group, scrolls to its row, and expands it →
    tests/component/pages/InvestmentsReportPage.test.tsx
18. an expanded stock shows its brokers with quantity, cost basis, market value, and share, its asset class, and its
    close with the date of the price; an expanded asset class or broker shows its stocks with quantity, market
    value, share, and return → tests/component/pages/InvestmentsReportPage.test.tsx
19. every expanded row shows Invested in the year, Net Dividends, Withholding Taxes, and Commissions, and Close
    collapses it → tests/component/pages/InvestmentsReportPage.test.tsx
20. Export CSV saves investments-holdings-{group}-{year}.csv of the shown table in the shown order, and Export PNG
    of the allocation names its group → tests/component/pages/InvestmentsReportPage.test.tsx

Insights:

21. the timeline shows 12 pairs of bars of Buy and Sell with the average of the buys and the net in the tooltip; a
    bar is not a link → tests/component/pages/InvestmentsReportPage.test.tsx
22. the mode Portfolio shows the lines of Cost Basis and Market Value up to the end of the period, and the mode
    Dividends 12 bars of Net Dividends and Taxes & Commissions with the average of the gross →
    tests/component/pages/InvestmentsReportPage.test.tsx
23. Portfolio by Original Currency lists the currencies with market value, share, and count of stocks, the stocks
    without a trading currency as No currency → tests/component/pages/InvestmentsReportPage.test.tsx
24. Commissions Spotlight shows the total, Trading against Service, the average per trade, the institutions with
    total, share, and trades, and the count of the institutions in its subtitle; without commissions it says so →
    tests/component/pages/InvestmentsReportPage.test.tsx
25. Dividends Spotlight shows the net with the gross and the net percent, the net monthly average, the annualized
    net for a partial year, the stocks with gross, net, and share, and the count of the stocks in its subtitle;
    without dividends it says so → tests/component/pages/InvestmentsReportPage.test.tsx

History:

26. Portfolio Growth shows a bar per year of Cost Basis and Unrealized Gain with the selected year highlighted and
    the return of the year end above a bar in Basis / Gain, a year with a loss as Market Value and solid red Unrealized
    Loss, and switches to Total with the value change above a bar → tests/component/pages/InvestmentsReportPage.test.tsx
27. Trends shows the cards Portfolio Value, Cost Basis, Dividends, and Commissions, a rise as favorable for the
    first three and as unfavorable for Commissions; a card is not a link →
    tests/component/pages/InvestmentsReportPage.test.tsx

All-Time:

28. All-Time Portfolio Return shows the four summary cards and proportion bars with Export PNG, and All-Time Return
    Breakdown lists the group, Invested, Cost Basis, Unrealized Gain, Realized Gain, Dividends, Taxes, Commissions, Net
    Return, and Return % with a Total row, switching the group with a call per group →
    tests/component/pages/InvestmentsReportPage.test.tsx
29. a group with every position sold out has the badge Closed, the table says that the Total has the service
    commissions no row has, and by Broker that the rows do not add up →
    tests/component/pages/InvestmentsReportPage.test.tsx
30. Export CSV saves investments-all-time-{group}-{as of}.csv of the shown table in the shown order →
    tests/component/pages/InvestmentsReportPage.test.tsx

Links to Data:

31. View in Data → Investments of an expanded stock opens Investments of that stock, and of a broker Investments of
    that broker; an expanded asset class has no link → tests/component/pages/InvestmentsReportPage.test.tsx
32. View in Data → Commissions of the spotlight opens Commissions with Investment = Yes →
    tests/component/pages/InvestmentsReportPage.test.tsx
33. a click on a stock of Dividends Spotlight opens Dividends of that stock, and View in Data → Dividends opens all
    of them → tests/component/pages/InvestmentsReportPage.test.tsx
34. a page of Data opened from the report shows the filters of the link and Back to Investments Report, which
    returns to the report at the same tab, year, currency, and scroll position →
    tests/component/layout/App.test.tsx
35. a write on the opened page, or any other navigation, forgets the way back → tests/component/layout/App.test.tsx

Components:

36. CommissionsSpotlightCard shows its totals, its bar, and its institutions, and calls onOpenCommissions from its
    link → tests/component/reports/CommissionsSpotlightCard.test.tsx
37. DividendsSpotlightCard shows its totals and its stocks, and calls onSelectStock from a stock and
    onOpenDividends from its link → tests/component/reports/DividendsSpotlightCard.test.tsx
38. StackedBarChart with the grouped layout draws the series of a point side by side →
    tests/component/reports/StackedBarChart.test.tsx
39. CategorySparklineGrid shows the growth of an item by its own favorable direction when it has one →
    tests/component/reports/CategorySparklineGrid.test.tsx

Also in this change, without a test of their own: `trends` in `methods` of `electron/ipc/contract.ts` and its types
in `electron/services/index.ts`, the new chart colors in `src/styles/chart-colors.ts`, the gallery entries of the new
and the changed components, `docs/design/user-interface.md`, `docs/reports.md`, and the changelog.

## Out of scope

- An Investments comparison and any change of the Comparison tab.
- A filter of Investments by asset class and a link from an asset class.
- Links from a month of the timeline, from a currency, from a card of Trends, and from a row of the all-time table.
- A link from the notes of the stocks sold more than held and of the stocks without a price.
- Any change of the rules of the portfolio, of the dividends, and of the commissions and taxes of investing.
