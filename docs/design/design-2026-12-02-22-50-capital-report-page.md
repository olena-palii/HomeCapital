Status: Approved (2026-12-02)

# Design — Capital Report Page

## Problem

The backend answers the Capital report (`capitalReports`), but its page in the menu is a placeholder. This release
builds the page: what is owned on the last day of the year (the portfolio, the money in accounts, and cash, less the
taxes still due), where it is held, how long it would last, and how it changed over the year and across years. It is
built on the Capital Report Backend release and on the Cash Flow Report page release.

## Public interface

### Backend addition (`electron/services/capital-reports.ts`)

`trends(options: CapitalHistoryOptions): Result<CapitalTrends>` (new, listed for IPC): the years of `history` per
line, with the growth, so that the page does not calculate it.

```ts
type CapitalTrendKey = 'net_worth' | 'investments' | 'liquid_cash' | 'cash';
type CapitalTrendRow = {
  key: CapitalTrendKey;
  /** From the first whole year above 0 to the latest whole year; `null` without two such years. */
  growth_percent: number | null;
  /** One point per year of the range, oldest first: the capital of the last day of the year. */
  points: { year: number; amount: number; partial: boolean }[];
};
/** In the order of the keys above. */
type CapitalTrends = { rows: CapitalTrendRow[] };
```

The points are the figures of `history`, and the growth is `seriesGrowth` of `core/reports.ts` over the whole
years. Every other value comes from `summary`, `accounts`, `monthlyTimeline`,
`runwayScenarios`, and `history` as they are.

### Menu (`src/layout/menu.ts`)

Unchanged: `reports/capital`, the title `Capital Report`. The Comparison tab is unchanged.

### `CapitalReportPage` (`src/pages/CapitalReportPage.tsx`)

```ts
type CapitalReportPageProps = {
  scope: ReportScope;
  /** Opens a page of Data with filters; `view` is where the user was, to come back to. */
  onOpenData?: (link: ReportLink, view: ReportView) => void;
  onOpenCurrencies?: () => void;
};
```

It follows the report page pattern of `user-interface.md` 4.7: the title with the refresh pill, the Report Period
bar, and three tabs. The bar shows the period and, when something is due, "Taxes due deducted: -{amount}"; under
it come the warning of records without a rate and the notes of the portfolio ("Sold more than held: {tickers}",
"{n} stocks without a price: {tickers}"). A tab without data shows one empty state, "No data available for {year}".

The capital is shown as of the last day of the period: December 31 of a past year, today for the current year. It
has three types with a fixed color each: **Investments**, **Banks**, **Cash**. The composition, the timeline, and the
history show the capital before the taxes due, which the bar names; the net worth and the liquid cash of the cards
are after them. An amount below zero is shown with its minus and has no share. In a stacked bar (Monthly
Capital Timeline and Capital History) it is drawn below the zero axis; in a donut and in ranked bars it is not
drawn, and a line under the chart names it with its amount, "{name} {amount} is not shown". A rise of the capital
is the favorable change.

A runway is shown as `"N months"` for 0–11 months, `"N years"` (or `"1 year"`) for exact multiples of 12 months, and `"X.Y years"` (one decimal) for others, `"No end"` when the passive income covers the spending, and `"No expenses in the last 12 months"` when there is nothing to divide by. A change of a runway is shown the same way with its sign, `"+8 months"`, `"-1.5 years"`, and `"0 months"` without a change.

**Overview**

1. **KPI strip**, four cards:
   - **Net Worth**: the amount and its change against the day before the period, as an amount and as a percent.
   - **Liquid Cash**: the amount after the taxes due, its change, and "{n} accounts".
   - **Investment Portfolio**: the market value, its change, and "{n} stocks".
   - **Capital Runway**: the runway of the net worth, the monthly spending it is divided by, and its change against
     the start.
2. **Capital Composition**: the toggle `By Type` (default), `By Institution`, `By Currency` and `Donut` (default) or
   `Ranked Bars`. The subtitle names the group, "Grouped by type", "Grouped by institution", or "Grouped by
   currency". Institutions and currencies take the fallback palette by rank. Export PNG
   `capital-composition-{group}-{year}-{currency}.png`.
3. **Accounts & Cash Balances**: a sortable table with the filter `All` (default), `Banks`, `Cash`: Institution,
   Account, Currency (`Multi-currency` for an account with several), Balance, Share. Under the rows, for `All`: a
   line **Taxes Due** with the amount below zero, one per tax year as "Taxes Due ({tax year})" when several years
   have something due, and a bold **Net Total**; for `Banks` and `Cash`, and when nothing is due, a bold **Total**.
   Export CSV `capital-accounts-{year}.csv`.
   - Drill-down of an account: its original currencies (Original Balance with the code of the currency, Converted,
     Share of Account), **View in Data → Balances** (that account), and Close. A change of the filter closes it.

**Insights**

1. **Monthly Capital Timeline**, full width: 12 stacked bars of Investments, Banks, and Cash at the end of each
   month, the total before the taxes and the change against the month before in the tooltip, a month in progress at
   reduced opacity, future months blank. A bar is not a link. Export PNG `capital-monthly-timeline-{year}-{currency}.png`.
2. **Capital Runway Scenarios**: the subtitle names the net passive income per month; the toggle `Net Worth`
   (default) and `Liquid Cash Only`, and `Cards` (default), `Table`, or `Visual Bars`. The section has one export
   button: Export CSV `capital-runway-scenarios-{year}.csv` on `Cards` and `Table`, Export PNG
   `capital-runway-scenarios-{capital}-{year}-{currency}.png` on `Visual Bars`.
   - Three scenarios, each with a badge: **Minimum** (`Mandatory only`), **Current Baseline** (`Average`),
     **Stress Test** (`+30% Spend`).
   - A card: the title and the badge, the monthly spending, the percent of it the passive income covers, the runway
     without the passive income, and the runway with the net passive income.
   - The table: Scenario, Monthly Spend, Without Passive, With Net Passive, Passive Boost (the change of the runway
     the passive income gives, "No end" for a covered scenario), Passive Coverage.
   - The visual bars: one horizontal bar per scenario on a shared axis of months, in two parts; above a bar its
     title with the monthly spending and the two runways, "{without} → {with}"; under the bars the legend "Without
     passive income" and "Extra from passive income". A scenario the passive income covers has a full bar and
     "No end".
3. **Capital Change Attribution**: a waterfall of Start {year}, Cash Flow, Market Gain (Market Loss below zero), and
   Final {year}; the tooltip of Cash Flow names the net invested in it. Export PNG
   `capital-attribution-{year}-{currency}.png`.

**History**

1. **Capital History**: a stacked bar of Investments, Banks, and Cash per year of the year list; the selected year
   highlighted, the change of the net worth against the year before above a bar, a year in progress at reduced
   opacity, and Net Worth in the tooltip. Export PNG
   `capital-history-{first year}-{last year}-{currency}.png`.
2. **Trends**: the grid of sparkline cards of `trends`: Net Worth, Investment Portfolio, Liquid Cash, Physical Cash.
   A card is not a link. Export PNG `capital-trends-{first year}-{last year}-{currency}.png`.

### Links from a report to Data (`src/App.tsx`, `src/pages/reports/links.ts`)

- `ReportLink.page` gains `data/balances`.
- `App` keeps `reports/capital` mounted for the way back, as it does the other reports.
- `BalancesPage` takes `initialFilters` and `back`, as `DividendsPage` does: `BalanceInitialFilter` (the account by
  its id, an optional sort).

### Components (`src/components/reports/`)

- `RunwayScenarioCard` (new): one scenario as a card.
- `RunwayBarsChart` (new): the scenarios as horizontal two-part bars on a shared axis of months.
- `WaterfallChart` of the Cash Flow Report page release is used as it is.
- `ReportTable` gains `footerRows` rendered in `<tfoot>` above the Total row (for the taxes due).
- `runway.ts` (new): `RunwayValue`, `formatRunway`, and `formatRunwayDelta`, the one way a runway and its change
  are shown.
- `ReportPeriodBar` takes the taxes due as its `note` and the notes of the page as its `extra`; its `monthlyNote`
  is optional.
- `reportCsv` takes an optional Total row: the file of the scenarios has none.
- `KpiMetricCard` (Net Worth, Liquid Cash, Investment Portfolio) and `KpiCard` (Capital Runway) of `KpiStrip`,
  `DonutChart`, `RankedBarsChart`, `StackedBarChart`, `CategorySparklineGrid`, and `ReportSection` are used as they
  are.
- `src/styles/chart-colors.ts` gains the fixed series `investments`, `banks`, `cash`, `marketGain`, `marketLoss`, `runway`, `runwayPassive`, `netWorth`, `capitalStart`, and `capitalFinal`,
  listed in `user-interface.md` 1.1, Chart Colors.

## Data model

None.

## Module shape

No new folder.

- `electron/services/capital-reports.ts`, `electron/services/index.ts`, `electron/ipc/contract.ts`: `trends`, with
  its tests in `tests/unit/capital-reports/` and in `tests/performance/capital-reports.large.test.ts`.
- `src/pages/CapitalReportPage.tsx`: the page, with `useReport`, `reportYears`, and `useReportExport`.
- `src/pages/reports/capital-columns.ts`: the rows and the columns of the accounts, of their drill-down, and of the
  scenarios, and the titles and badges of the scenarios.
- `src/App.tsx`, `src/pages/reports/links.ts`, `src/pages/BalancesPage.tsx`: as above.
- `src/components/reports/`, `src/gallery/`: the new and the changed components, each in the gallery.
- Tests: `tests/component/pages/CapitalReportPage.test.tsx`; `tests/component/layout/App.test.tsx` for the way
  back; `tests/component/reports/RunwayScenarioCard.test.tsx` and `RunwayBarsChart.test.tsx`.
- Docs: `docs/design/user-interface.md` gets Reports: Capital and the new chart colors; `docs/reports.md` gets
  `trends`.

## Architecture map

None: the page joins `Pages`, and `capital-reports` gains no dependency.

## Boundaries

- `src/README.md`: the page reaches the main process only through `window.api` and imports only types from `@ipc`
  and `@services`; `components/reports` takes props only, and Recharts stays inside it; every new or changed
  component is in the gallery in the same commit; colors through role classes and `chart-colors.ts`, values through
  `format/formatters.ts`.
- Imports inside `pages/` go one way: `links.ts` names no filter type of a page; the report page builds the filters
  with the type of the page it links to.
- `user-interface.md` 4.7: the page never sums records and never converts; it may derive a display value from
  figures the backend returned.
- A number that adds up records of several pages of Data is not a link: only an account opens Data.
- `electron/README.md`, report services: `trends` only reads, takes its years from the caller, and gives the
  figures of `history` in one read of the balances and one valuation of the portfolio.
- This release is built after the Capital Report Backend release and after the Cash Flow Report page release.
