Status: Approved (2026-12-02)

# Design — Investments Report Page

## Problem

The backend answers the Investments report (`investmentReports`), but its page in the menu is a placeholder. This
release builds the page: what the portfolio is worth and what it is made of, what was bought, sold, and paid out in
the year, what investing cost, how the portfolio grew across years, and what every position returned since its first
buy. It is built on the Taxes & Fees Report page release.

## Public interface

### Backend addition (`electron/services/investment-reports.ts`)

`trends(options: InvestmentHistoryOptions): Result<InvestmentTrends>` (new, listed for IPC): the years of `history`
per line, with the growth, so that the page does not calculate it.

```ts
type InvestmentTrendKey = 'market_value' | 'cost_basis' | 'dividends' | 'commissions';
type InvestmentTrendRow = {
  key: InvestmentTrendKey;
  /** From the first whole year above 0 to the latest whole year; `null` without two such years. */
  growth_percent: number | null;
  /** One point per year of the range, oldest first: the value at the end of the year, or the flow of the year. */
  points: { year: number; amount: number; partial: boolean }[];
};
/** In the order of the keys above. */
type InvestmentTrends = { rows: InvestmentTrendRow[] };
```

The points are the figures of `history`: `market_value` and `cost_basis` at the end of each year, `dividends` (the
gross) and `commissions` of each year. Every other value comes from `summary`, `holdings`, `monthlyTimeline`,
`currencyMix`, `commissions`, `dividends`, `history`, and `allTime` as they are.

### Menu (`src/layout/menu.ts`)

Unchanged: `reports/investments`, the title `Investments Report`. The Comparison tab is unchanged.

### `InvestmentsReportPage` (`src/pages/InvestmentsReportPage.tsx`)

```ts
type InvestmentsReportPageProps = {
  scope: ReportScope;
  /** Opens a page of Data with filters; `view` is where the user was, to come back to. */
  onOpenData?: (link: ReportLink, view: ReportView) => void;
  onOpenCurrencies?: () => void;
};
```

It follows the report page pattern of `user-interface.md` 4.7 and the layout of the other reports: the title with
the refresh pill, the Report Period bar, and four tabs. The bar shows the warning of amounts without a rate of
`summary`, and two notes of the portfolio when they apply: "Sold more than held: {tickers}" and
"{n} stocks without a price: {tickers}". A tab without data shows one empty state, "No data available for {year}".
A gain is the favorable change (`success`), a loss the unfavorable one (`danger`); a commission and a tax are costs.

The portfolio is shown as of the last day of the period: December 31 of a past year, today for the current year.
Three groups are used by the allocation, the holdings, and the all-time table: **Asset Class**, **Stock**,
**Broker**. An asset class has a fixed color; stocks and brokers take the fallback palette by rank.

**Overview**

1. **KPI strip**, three cards:
   - **Portfolio Value**: the market value on the last day, its change against the day before the period in
     percent, and the market gain or loss of the period.
   - **Net Dividends**: the net, "Gross {gross}", and the change of the gross against
     the year before.
   - **Portfolio Structure**, two columns wide: the two-part bar of Cost Basis against Unrealized Gain (or Market Value
     against Unrealized Loss when at a loss), Prior Basis against "Added in {year}" (or Current Basis against "Reduced
     in {year}"), and the return in percent at the top right.
2. **Portfolio Allocation**: the toggle of the group and `Donut` (default) or `Ranked Bars`, by market value. A
   click on a part switches the breakdown to its group, scrolls to its row, and expands it. Export PNG
   `investments-allocation-{group}-{year}-{currency}.png`.
3. **Holdings Breakdown**: one sortable table per group, with its own toggle of the group, a bold Total row, and a
   drill-down of the clicked row. Export CSV `investments-holdings-{group}-{year}.csv`.
   - Columns: the group, Quantity (Stock only), Cost Basis, Market Value, Weight, Unrealized Gain (Unrealized Loss
     when the total is a loss), Return %, Dividends (the gross).
   - By Broker a note under the table says that the cost and the gains of the rows do not add up to the total: the
     average cost of a stock is kept per broker.
   - Drill-down of a stock: its brokers (Broker, Quantity, Cost Basis, Market Value, Share), with its asset class
     and its close with the date of the price. Drill-down of an asset class or of a broker: its stocks (Stock,
     Quantity, Market Value, Share, Return %).
   - Every drill-down has four tiles, Invested in {year} (the buys), Net Dividends, Withholding Taxes, and
     Commissions, and Close. A stock and a broker have **View in Data → Investments** (that stock, that broker); an
     asset class has no link.

**Insights**

1. **Monthly Investment Timeline**, full width, with the toggle of three modes. A bar is not a link. Export PNG
   `investments-monthly-timeline-{mode}-{year}-{currency}.png`.
   - `Portfolio` (default): 12 stacked bars of Cost Basis and Unrealized Gain (or Market Value and Unrealized Loss in a
     loss month) at the end of each month up to the end of the period.
   - `Activity`: 12 grouped bar pairs (Buy and Sell side by side), the dashed line of the monthly average of the buys,
     and "Net (Buy − Sell)" in the tooltip.
   - `Dividends`: 12 stacked bars of Net Dividends and of Taxes & Commissions (the gross less the net), the dashed
     line of the monthly average of the gross, and the gross in the tooltip.
   - A month in progress is at reduced opacity; future months are blank.
2. **Portfolio by Original Currency**, full width: the market value by the trading currency of the stocks, with the
   share and the count of stocks; the stocks without a trading currency are one row, `No currency`. A row is not a
   link.
3. **Commissions Spotlight** and **Dividends Spotlight**, side by side.
   - **Commissions Spotlight**: the subtitle "{n} institutions in {year}"; Commissions, the two-part bar of
     Trading against Service, Avg per Trade, and the institutions with their total, share, and trades.
     **View in Data → Commissions** (Investment = Yes).
   - **Dividends Spotlight**: the subtitle "{n} dividend-paying stocks in {year}"; Net Dividends with "Gross
     {gross}" and the net as a percent of the gross, Net Monthly Average, the annualized net for a partial year, and
     the stocks with their gross, net, and share. A click on a stock opens Data → Dividends of that stock;
     **View in Data → Dividends** opens all of them.

**History**

1. **Portfolio Growth**: a bar per year of the year list with the toggle `Basis / Gain` (default) and `Total`; the
   selected year highlighted, the return of the year end above a bar in `Basis / Gain` and the change of the value
   against the year before in `Total` (`success` above zero, `danger` below, muted at zero), a year in progress at
   reduced opacity. `Basis / Gain` stacks Cost Basis and Unrealized Gain; in a year with a loss it stacks Market Value
   and solid red Unrealized Loss, so the top of the bar is still the cost basis. The tooltip names Portfolio Value,
   Cost Basis, and Unrealized Gain or Loss. Export PNG
   `investments-growth-{first year}-{last year}-{currency}.png`.
2. **Trends**: the grid of sparkline cards of `trends`: Portfolio Value, Cost Basis, Dividends, Commissions. A rise
   is favorable for the first three and unfavorable for Commissions. A card is not a link. Export PNG
   `investments-trends-{first year}-{last year}-{currency}.png`.

**All-Time**

1. **All-Time Portfolio Return**: four summary cards (Invested with Cost Basis, Unrealized Gain/Loss, All-Time Dividends,
   All-Time Taxes & Commissions), five proportion bars against invested (Unrealized, Realized when non-zero, Gross
   Dividends, Taxes Paid, Commissions Paid), and Net Return in the subtitle. Export PNG
   `investments-all-time-return-{as of}-{currency}.png`.
2. **All-Time Return Breakdown**, as of the last day of the period: one sortable table with the toggle of the group
   and a bold Total row. Export CSV `investments-all-time-{group}-{as of}.csv`.

- Columns: the group, Invested, Cost Basis, Unrealized Gain, Realized Gain, Dividends, Taxes, Commissions, Net
  Return, Return % (the net return against Invested).
- A group whose every position is sold out has the badge `Closed`.
- By Broker the same note as in the holdings; in every group a note says that the Total also has the service
  commissions, which no row has.
- A row has no drill-down and no link.

### Links from a report to Data (`src/App.tsx`, `src/pages/reports/links.ts`)

- `ReportLink.page` gains `data/investments`.
- `App` keeps `reports/investments` mounted for the way back, as it does the other reports.
- `InvestmentsPage` takes `initialFilters` and `back`, as `DividendsPage` does: `InvestmentInitialFilter` (the
  stock by its ticker, the broker by its id, an optional sort).
- `CommissionInitialFilter` gains `investment`.
- Dividends opens with `stock` of `DividendInitialFilter`, which it already has.

### Components (`src/components/reports/`)

- `CommissionsSpotlightCard` and `DividendsSpotlightCard` (new): what the two spotlights show, with
  `onOpenCommissions`, and with `onOpenDividends` and `onSelectStock`.
- `StackedBarChart` takes an optional `grouped` layout: the series of a point side by side instead of stacked.
- `CategorySparklineItem` takes an optional `favorable` of its own, which wins over the one of the grid.
- `CurrencyMixCard` is used with the noun `stock`.
- `KpiStrip` cards, `DonutChart`, `RankedBarsChart`, `ReportTable`, `LineChart`, `ReportPeriodBar` with its extra
  note, and `ReportSection` are used as they are.
- `src/styles/chart-colors.ts` gains a color per asset class (with one for a stock without a class) and the fixed
  series `buy`, `sell`, `costBasis`, `marketValue`, `unrealizedGain`, `unrealizedLoss`, `netDividends`, `trading`,
  and `service`, listed in `user-interface.md` 1.1, Chart Colors.

## Data model

None.

## Module shape

No new folder.

- `electron/services/investment-reports.ts`, `electron/services/index.ts`, `electron/ipc/contract.ts`: `trends`,
  with its tests in `tests/unit/investment-reports/` and in `tests/performance/investment-reports.large.test.ts`.
- `src/pages/InvestmentsReportPage.tsx`: the page, with `useReport`, `reportYears`, and `useReportExport`.
- `src/pages/reports/investment-columns.ts`: the columns of the holdings, of their drill-downs, and of the all-time
  table.
- `src/App.tsx`, `src/pages/reports/links.ts`, `src/pages/InvestmentsPage.tsx`, `src/pages/CommissionsPage.tsx`: as
  above.
- `src/components/reports/`, `src/gallery/`: the new and the changed components, each in the gallery.
- Tests: `tests/component/pages/InvestmentsReportPage.test.tsx`; `tests/component/layout/App.test.tsx` for the way
  back; `tests/component/reports/` for the two new cards and the two changed components.
- Docs: `docs/design/user-interface.md` gets Reports: Investments after Reports: Taxes & Fees and the new chart
  colors; `docs/reports.md` gets `trends`.

## Architecture map

None: the page joins `Pages`, and `investment-reports` gains no dependency.

## Boundaries

- `src/README.md`: the page reaches the main process only through `window.api` and imports only types from `@ipc`
  and `@services`; `components/reports` takes props only, and Recharts stays inside it; every new or changed
  component is in the gallery in the same commit; colors through role classes and `chart-colors.ts`, values through
  `format/formatters.ts`.
- Imports inside `pages/` go one way: `links.ts` names no filter type of a page; the report page builds the filters
  with the type of the page it links to.
- `user-interface.md` 4.7: the page never sums records and never converts; it may derive a display value from
  figures the backend returned, such as the gross dividends of a month less their net.
- A number that adds up records of several pages of Data is not a link; a card over two pages has a link to each.
- The page asks `holdings` and `allTime` once per group it shows, and `allTime` with `as_of` equal to the last day
  of the period.
- `electron/README.md`, report services: `trends` only reads, takes its years from the caller, and gives the
  figures of `history` in one valuation of the portfolio.
- This release is built after the Taxes & Fees Report page release.
