Status: Approved (2026-12-02)

# Design — Taxes & Fees Report Page

## Problem

The backend answers the Taxes & Fees report (`taxFeeReports`), but there is no page for it. This release builds the
page: what the year cost in taxes and in fees, by type, country, and institution, what is still due for the tax
year, month by month and across years, with links to the records behind the numbers. It is built on the Incomes
Report page release.

## Public interface

### Backend additions (`electron/services/tax-fee-reports.ts`, `taxes-due.ts`, `core/reports.ts`)

Backend additions so that the page calculates none of them:

- `bankCommissions` also answers `monthly_average`: the bank commissions and the hidden fees of the whole months of
  the period per month, `whole_months`, `commissions_percent`, `hidden_fees_percent`, and `percent` on each
  `BankCommissionRow`.
- `percent` on the countries of a tax type (`TaxCountryAmount`) and on the institutions of a fee type
  (`FeeTypeRow['institutions']`).
- `expected_rate` on `TaxesDueSummary` and `due_percent` on `TaxesDueCategory` (`electron/services/taxes-due.ts`).
- `seriesGrowth` in `electron/services/core/reports.ts`, shared between `tax-fee-reports.ts` and `income-reports.ts`.
- `trends(options: TaxFeeHistoryOptions): Result<TaxFeeTrends>` (new, listed for IPC): the years of a range per
  line, as `categoryHistory` of the incomes.

```ts
type TaxFeeTrendKey = 'taxes' | `tax:${TaxType}` | 'commissions' | 'hidden_fees';
type TaxFeeTrendRow = {
  key: TaxFeeTrendKey;
  total: number;
  /** From the first whole year above 0 to the latest whole year; `null` without two such years. */
  growth_percent: number | null;
  /** One point per year of the range, oldest first. */
  points: { year: number; amount: number; partial: boolean }[];
};
/** All the taxes first, then the tax types with something in the range, then the commissions and the hidden fees. */
type TaxFeeTrends = { rows: TaxFeeTrendRow[] };
```

Every other value comes from `summary`, `monthlyTimeline`, `taxesByCountry`, `bankCommissions`, `topTaxes`,
`topCommissions`, `topHiddenFees`, and `history` as they are.

### Menu (`src/layout/menu.ts`)

The Reports tab gains **Taxes & Fees** after Incomes: the id `reports/taxes-fees`, the title `Taxes & Fees Report`,
the icon `Percent`. The Comparison tab is unchanged.

### `TaxesFeesReportPage` (`src/pages/TaxesFeesReportPage.tsx`)

```ts
type TaxesFeesReportPageProps = {
  scope: ReportScope;
  /** Opens a page of Data with filters; `view` is where the user was, to come back to. */
  onOpenData?: (link: ReportLink, view: ReportView) => void;
  onOpenCurrencies?: () => void;
};
```

It follows the report page pattern of `user-interface.md` 4.7 and the layout of the Incomes Report (6.2): the title
with the refresh pill, the Report Period bar with the warning of amounts without a rate, and three tabs. The bar
also names the tax year. A tab without data for the year shows one empty state, "No data available for {year}".
Taxes and fees are costs: a rise is the unfavorable change (`danger`), a fall the favorable one (`success`). An
amount below zero is shown with its minus and has no share. A tax type and a fee type have a fixed color each.

The report has three groups, used by the composition and by the breakdown: **Taxes** (by tax type), **Taxes Due**
(by income category), **Fees** (by commission type, with the hidden fees as the type Hidden Fee).

**Overview**

1. **KPI strip**, three cards:
   - **Taxes & Fees**: the burden, its percent of all incomes, and the change against the year before.
   - **Taxes Due**: what is due for the tax year, "{paid} paid of {expected} expected", and `Settled` when nothing
     is due.
   - **Burden Structure**, two columns wide: two two-part bars, Taxes against Fees and Direct against Withheld.
2. **Taxes & Fees Composition**: the toggle of the group (`Taxes`, `Taxes Due`, `Fees`) and `Donut` (default) or
   `Ranked Bars`. The group Taxes Due shows the categories with something due. A click on a part switches the
   breakdown to its group, scrolls to its row, and expands it. Export PNG
   `taxes-fees-composition-{group}-{year}-{currency}.png`.
3. **Taxes & Fees Breakdown**: one sortable table per group, with the same toggle of the group, a bold Total row,
   and a drill-down of the clicked row. Export CSV `taxes-fees-{group}-{year}.csv`.
   - **Taxes**: Tax Type, Total, Share, Direct, Withheld, Count. Drill-down: its countries with amount and share,
     and **View in Data → Taxes** (that type).
   - **Taxes Due**: Income Category, Gross Income, Expected Rate, Expected Tax, Paid, Taxes Due (`Settled` when 0).
     Drill-down: the bar of paid against expected, **Edit Expected Rate** (Data → Income Categories), and
     **View in Data → Taxes** (by tax year).
   - **Fees**: Fee Type, Source (`Commissions` or `Transfers`), Total, Share, Count. Drill-down: its institutions
     with amount, share, and count, and **View in Data → Commissions** (that type), or **View in Data → Transfers**
     (transfers with both sides) for the hidden fees.

**Insights**

1. **Monthly Taxes & Fees Timeline**, full width: 12 stacked bars with the toggle `Taxes / Fees`,
   `By Tax Type`, `Direct / Withheld`; the dashed line of the monthly average (of the burden in the first mode, of
   the taxes in the other two), a month in progress at reduced opacity, future months blank. A bar is not a link.
   Export PNG `taxes-fees-monthly-timeline-{year}-{currency}.png`.
2. **Two columns** below the timeline:
   - Left: **Taxes by Country**, **Commissions by Type**, then **Largest Taxes**. Ranked bars with share and count; a
     country is shown by its name from the catalog, and taxes without a country as `No country` (not a link). A click
     on a country opens Data → Taxes of that country. Largest Taxes lists the 5 largest records with **View in Data →
     Taxes**, largest first.
   - Right: **Bank Commissions Spotlight**, then **Largest Commissions**. The spotlight shows the total of the bank
     fees, their monthly average, the two-part bar of Banking & ATM against Hidden Fee, the institutions with their
     commissions and hidden fees, and the 5 largest hidden fees. The subtitle counts the transfers with a hidden fee.
     Two links: **View in Data → Commissions** (types Banking and ATM) and **View in Data → Transfers** (transfers
     with both sides). Largest Commissions lists the 5 largest records with **View in Data → Commissions**, largest
     first.

**History**

1. **Taxes & Fees History**: a stacked bar per year of the year list with the toggle `Taxes / Fees`,
   `By Tax Type`; the selected year highlighted, the effective tax rate above a whole year, the dashed run-rate
   above a year in progress, and the effective tax rate in the tooltip. Export PNG
   `taxes-fees-history-{first year}-{last year}-{currency}.png`.
2. **Trends**: the grid of sparkline cards of `trends`: Total Taxes, a card per tax type (`Income Taxes`,
   `Social Taxes`, `Medical Taxes`, `Military Taxes`, `Unknown Taxes`), Commissions, Hidden Fee. A card is not a link.
   Export PNG `taxes-fees-trends-{first year}-{last year}-{currency}.png`.

### Links from a report to Data (`src/App.tsx`, `src/pages/reports/links.ts`)

- `ReportLink.page` gains `data/taxes`, `data/commissions`, `data/transfers`, and `data/income-categories`.
- `App` keeps `reports/taxes-fees` mounted for the way back, as it does the two other reports.
- `TaxesPage`, `CommissionsPage`, and `TransfersPage` take `initialFilters` and `back`, as `IncomesPage` does:
  `TaxInitialFilter` (type, country, `yearBy`, an optional sort), `CommissionInitialFilter` (type, an optional
  sort), `TransferInitialFilter` (`sides`). `IncomeCategoriesPage` takes `back` only.

### Components (`src/components/reports/`)

- `BankCommissionsSpotlightCard` (new): what the Bank Commissions Spotlight shows, with `onOpenCommissions` and
  `onOpenTransfers`.
- `KpiStrip` gains `KpiBurdenCard` and `KpiTaxesDueCard` built on `KpiCard`; `ReportTable` gains `zeroLabel` (for
  `Settled`); `RankedBarsChart` allows a row to opt out of selection (`selectable?: false`, for `No country`);
  `ReportPeriodBar` takes an optional extra note for the tax year. `DonutChart`, `StackedBarChart`,
  `CategorySparklineGrid`, `TopRecordsCard`, and `ReportSection` are used as they are.
- `src/styles/chart-colors.ts` gains the fixed series `taxes`, `fees`, `direct`, `withheld`, a color per tax type,
  and a color per fee type, listed in `user-interface.md` 1.1, Chart Colors.

## Data model

None.

## Module shape

No new folder.

- `electron/services/tax-fee-reports.ts`, `electron/services/index.ts`, `electron/ipc/contract.ts`: the monthly
  average of the bank commissions and `trends`, with their tests in `tests/unit/tax-fee-reports/` and `trends` in
  `tests/performance/tax-fee-reports.large.test.ts`.
- `src/pages/TaxesFeesReportPage.tsx`: the page, with `useReport`, `reportYears`, and `useReportExport`.
- `src/pages/reports/tax-fee-columns.ts`: the columns of the three tables of the breakdown.
- `src/App.tsx`, `src/layout/menu.ts`, `src/pages/reports/links.ts`, `src/pages/TaxesPage.tsx`,
  `src/pages/CommissionsPage.tsx`, `src/pages/TransfersPage.tsx`, `src/pages/IncomeCategoriesPage.tsx`: as above.
- `src/components/reports/`, `src/gallery/`: the new and the changed components, each in the gallery.
- Tests: `tests/component/pages/TaxesFeesReportPage.test.tsx`; `tests/component/layout/App.test.tsx` for the menu
  and the way back; `tests/component/reports/BankCommissionsSpotlightCard.test.tsx`.
- Docs: `docs/design/user-interface.md` gets Reports: Taxes & Fees after Reports: Incomes, the menu item, and the
  new chart colors; `docs/reports.md` gets `trends` and the monthly average of the bank commissions.

## Architecture map

None: the page joins `Pages`, and `tax-fee-reports` gains no dependency.

## Boundaries

- `src/README.md`: the page reaches the main process only through `window.api` and imports only types from `@ipc`
  and `@services`; `components/reports` takes props only, and Recharts stays inside it; every new or changed
  component is in the gallery in the same commit; colors through role classes and `chart-colors.ts`, values through
  `format/formatters.ts`.
- Imports inside `pages/` go one way: `links.ts` names no filter type of a page; the report page builds the filters
  with the type of the page it links to.
- `user-interface.md` 4.7: the page never sums records and never converts; it may derive a display value from
  figures the backend returned, such as the burden as a percent of the gross income.
- A number that adds up records of several pages of Data is not a link; a card over two pages has a link to each.
- `electron/README.md`, report services: `trends` only reads, takes its years from the caller, and is summed by the
  database as `history` is.
- This release is built after the Incomes Report page release.
