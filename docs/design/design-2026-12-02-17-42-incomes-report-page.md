Status: Approved (2026-12-02)

# Design — Incomes Report Page

## Problem

The backend answers the Incomes report (`incomeReports`), but **Reports → Earnings** is still a placeholder. This
release builds the page: what was earned in the year by category, active against passive, the expected taxes and the
net income, month by month and across years, with links to the records behind every number.

## Public interface

No backend change: the page reads `window.api.incomeReports` (`summary`, `monthlySummary`, `monthlyTimeline`,
`currencyMix`, `topIncomes`, `history`, `categoryHistory`). Every value is calculated by the backend
(`user-interface.md` 4.7); the page only formats and re-sorts table rows.

### Menu (`src/layout/menu.ts`)

The report subject `earnings` becomes `incomes`: the ids `reports/incomes` and `comparison/incomes`, the label
`Incomes`, the titles `Incomes Report` and `Incomes Comparison`, the icon `HandCoins`. The comparison page stays a
placeholder. The section `Earnings` of the Data tab keeps its name.

### `IncomesReportPage` (`src/pages/IncomesReportPage.tsx`)

```ts
type IncomesReportPageProps = {
  scope: ReportScope;
  /** Opens a page of Data with filters; `view` is where the user was, to come back to. */
  onOpenData?: (link: ReportLink, view: ReportView) => void;
  onOpenCurrencies?: () => void;
};
```

It follows the report page pattern of `user-interface.md` 4.7 and the layout of the Expenses Report (6.1): the title
with the refresh pill, the Report Period bar with the warning of amounts without a rate, and three tabs. A tab
without data for the year shows one empty state, "No data available for {year}". A row is a category of incomes or
all the dividends, keyed `incomes:{category_id}` or `dividends`; a row without a color takes one of the fallback
palette, the dividends a fixed one. An amount below zero is shown with its minus and has no share, as in 6.1,
Refunds. A rise of the incomes is the favorable change (`success`), a fall the unfavorable one (`danger`).

**Overview**

1. **KPI strip**, three cards:
   - **Total Incomes**: the gross, the count of records, and the change against the year before.
   - **Monthly Average**: the average of the whole months with its `÷ {N} mo.` badge, and the projected full year
     for a partial year, or the average per record for a whole one.
   - **Income Structure**, two columns wide: a two-part bar of Active against Passive with amounts and shares, and
     under it the total net income and the total expected tax with its percent of the gross.
2. **Incomes by Category**: `Donut` (default) or `Ranked Bars`, as Expenses by Category: the largest 9 and
   `Other (N)`; a click on a row scrolls to it in Income Breakdown and expands it. Export PNG
   `incomes-by-category-{year}-{currency}.png`.
3. **Income Breakdown**: one sortable table with the toggle `Yearly` / `Monthly Avg`. Columns: Category (with its
   color dot), Yearly or Monthly Avg, Share (with its bar), Active, Passive, Expected Tax, Net Income, Count; a bold
   Total row. A click on a row expands its drill-down: its 12 monthly bars, where its expected tax comes from
   ("Expected tax rate: 18.0%", or "Taxes withheld" for a row without a rate), its 5 largest records (a dividend
   with its ticker), and the link **View in Data → Incomes**, or **View in Data → Dividends** for the dividends.
   Export CSV `income-breakdown-{year}.csv`.

**Insights**

1. **Monthly Income Timeline**, full width: 12 stacked bars with the toggle `Active / Passive`, `Net / Tax`,
   `Total Only`; the dashed line of the monthly average, the peak month in the legend, a month in progress at
   reduced opacity (in progress), future months blank. A click on a month opens Data → Incomes of that month. Export
   PNG `income-monthly-timeline-{year}-{currency}.png`.
2. **Income by Original Currency** and **Largest Incomes** (stacked in the left column) beside **Passive Income
   Spotlight** (in the right column):
   - **Income by Original Currency**: the bar and the list of the gross per original currency with share and count (a
     click opens Data → Incomes of that currency).
   - **Largest Incomes**: the 5 largest records of the year.
   - **Passive Income Spotlight**: the total passive income with its share of the gross, its monthly average, the
     projected full year for a partial year, the two-part bar of Dividends against Passive incomes, and the 5 largest
     passive payouts. Two links: **View passive in Data → Incomes** opens Data → Incomes with Passive: Yes, largest
     first, and **View in Data → Dividends** opens Data → Dividends, largest first (each with one-step Back).

**History**

1. **Income History**: a stacked bar per year of the year list with the toggle `Active / Passive`, `Net / Tax`; the
   selected year highlighted, the change against the year before above a whole year, the dashed run-rate above a
   year in progress. Export PNG `income-history-{first year}-{last year}-{currency}.png`.
2. **Trends**: the grid of sparkline cards, one per row, largest first, and a card **All Passive Income**. A click
   opens Data → Incomes of the category, Data → Dividends for the dividends, and Data → Incomes with Passive: Yes for
   the passive card. Export PNG `income-trends-{first year}-{last year}-{currency}.png`.

### Links from a report to Data (`src/App.tsx`, `src/pages/reports/`)

One way back serves every report in place of the one written for the Expenses Report:

```ts
/** A page of Data a report opens, with the filters and the sort it opens with. */
type ReportLink = {
  page: 'data/expenses' | 'data/incomes' | 'data/dividends';
  /** The initial filters of that page; the report that builds the link types them. */
  filters: Record<string, unknown>;
};
/** Where the user was on a report when a link was clicked. */
type ReportView = { scrollTop: number };
```

- `App` keeps the report that was left (`reports/expenses` or `reports/incomes`) mounted and hidden while the opened
  page shows **Back to {report title}**, and restores its year, currency, and scroll position on Back. Everything
  else is as `user-interface.md` 6.1, Back to the report: one step only, `Alt+ArrowLeft` and `Cmd+[`, a write on the
  opened page or any other navigation forgets the way back.
- `ExpensesReportPage` takes `onOpenData` in place of `onOpenExpenses`; what it shows and does is unchanged.
- `IncomesPage` and `DividendsPage` take `initialFilters` and `back`, as `ExpensesPage` does.
  `IncomeInitialFilter` is a part of the filters of the page (month, original currency, categories, passive) with an
  optional sort; `DividendInitialFilter` the same of its page (month, original currency, stocks). A page opened by a
  link shows the same year, has its filter panel open, and sorts by the converted amount, largest first, where the
  report ranks records.

### Components (`src/components/reports/`)

- `KpiStrip` becomes the grid only; its cards are exported and built by the page: `KpiTotalCard` (amount, count,
  change, and which direction is favorable), `KpiAverageCard`, `KpiSplitCard` (a two-part bar with labels, amounts,
  shares, colors, an optional footer, and its width in columns). The Expenses Report builds the same four cards.
- `TopExpensesCard` becomes `TopRecordsCard` with `TopRecordItem`: the same list, with an optional mark of a record
  (a subscription for an expense, the ticker for a dividend) and an empty text the page gives.
- `PassiveIncomeSpotlightCard` (new): what the Passive Income Spotlight shows, with `onOpenPassive` and
  `onOpenDividends`.
- `CategorySparklineGrid` identifies an item by a string key and takes one `onSelect(key)`; the Expenses Report passes
  the keys of its categories and of its subscriptions card.
- `DonutChart`, `RankedBarsChart`, `ReportTable`, `StackedBarChart`, `CurrencyMixCard`, `ReportPeriodBar`, and
  `ReportSection` are used as they are.
- `src/styles/chart-colors.ts` gains the fixed series `active`, `passive`, `netIncome`, `expectedTax`, and
  `dividends`, listed in `user-interface.md` 1.1, Chart Colors.

## Data model

None.

## Module shape

No new folder.

- `src/pages/IncomesReportPage.tsx`: the page, with `useReport`, `reportYears`, and `useReportExport` of
  `src/pages/reports/`.
- `src/pages/reports/income-columns.ts`: the columns of Income Breakdown, next to `expense-columns.ts`.
- `src/pages/reports/links.ts`: `ReportLink` and `ReportView`.
- `src/App.tsx`, `src/layout/menu.ts`, `src/pages/IncomesPage.tsx`, `src/pages/DividendsPage.tsx`,
  `src/pages/ExpensesReportPage.tsx`: as above.
- `src/components/reports/`, `src/gallery/`: the changed and the new components, each in the gallery.
- Tests: `tests/component/pages/IncomesReportPage.test.tsx`; `tests/component/layout/App.test.tsx` for the menu and
  the way back of both reports; `tests/component/reports/` for `KpiStrip`, `TopRecordsCard`,
  `PassiveIncomeSpotlightCard`, and `CategorySparklineGrid`.
- Docs: `docs/design/user-interface.md` gets 6.2 Reports: Incomes (the comparison becomes 6.3), the renamed menu
  items in 3.3 and 1.6, the new chart colors, and the roadmap.

## Architecture map

None: the page joins `Pages`, which already imports the report parts.

## Boundaries

- `src/README.md`: the page reaches the main process only through `window.api` and imports only types from `@ipc`
  and `@services`; `components/reports` takes props only, and Recharts stays inside it; every changed or new
  component is in the gallery in the same commit; colors through role classes and `chart-colors.ts`, values through
  `format/formatters.ts`.
- Imports inside `pages/` go one way: `pages/reports` imports only `pages/shared`, so `links.ts` names no filter
  type of a page; a report page builds the filters with the type of the page it links to, and `App` passes them on.
- `user-interface.md` 4.7: every figure the backend owns is calculated by the backend; the page never sums records or
  converts currencies, though it may derive a display value from figures the backend already returned (an average per
  record, the other part of a two-part share, a subtitle built from the returned rows).
- New rule, written into `user-interface.md` 4.7: a report opens Data through one `ReportLink`, and `App` keeps one
  report at a time for the way back.
