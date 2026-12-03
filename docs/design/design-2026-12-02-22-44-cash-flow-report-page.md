Status: Approved (2026-12-02)

# Design — Cash Flow Report Page

## Problem

The backend answers the Cash Flow report (`cashFlowReports`), but there is no page for it. This release builds the
page: where the gross income of the year went (taxes, fees, expenses, investing, and what was left as cash), month
by month and across years. It is built on the Cash Flow Report Backend release.

## Public interface

### Backend addition (`electron/services/cash-flow-reports.ts`)

`trends(options: CashFlowHistoryOptions): Result<CashFlowTrends>` (new, listed for IPC): the years of `history` per
line, with the growth, so that the page does not calculate it.

```ts
type CashFlowTrendKey = 'gross_income' | 'taxes' | 'fees' | 'net_savings' | 'expenses' | 'net_invested' | 'liquid_cash';
type CashFlowTrendRow = {
  key: CashFlowTrendKey;
  /** From the first whole year above 0 to the latest whole year; `null` without two such years. */
  growth_percent: number | null;
  /** One point per year of the range, oldest first. */
  points: { year: number; amount: number; partial: boolean }[];
};
/** In the order of the keys above. */
type CashFlowTrends = { rows: CashFlowTrendRow[] };
```

The points are the figures of `history`. Every other value comes from `summary`, `monthlyTimeline`, and `history`
as they are.

### Menu (`src/layout/menu.ts`)

The Reports tab gains **Cash Flow** as its first item: the id `reports/cash-flow`, the title `Cash Flow Report`, the
icon `ArrowDownUp`. The Comparison tab is unchanged.

### `CashFlowReportPage` (`src/pages/CashFlowReportPage.tsx`)

```ts
type CashFlowReportPageProps = {
  scope: ReportScope;
  onOpenCurrencies?: () => void;
};
```

It follows the report page pattern of `user-interface.md` 4.7: the title with the refresh pill, the Report Period
bar with the warning of amounts without a rate of `summary`, and three tabs. A tab without data for the year shows
one empty state, "No data available for {year}". The page has no link to Data: its figures add up records of
several pages.

The gross income has five parts, each with a fixed color, always in this order: **Expenses**, **Taxes**, **Fees**,
**Invested**, **Liquid Cash**. Fees are the commissions and the hidden fees of transfers; the waterfall tooltip and
the monthly CSV export name the two apart. Invested is the net invested: the buys less the sells. Liquid Cash is what
was left as cash, an estimate from the records and not a balance.

A part below zero (more sold than bought, or more invested than saved) is drawn below the zero axis on the stacked bar
charts (Monthly Cash Flow Timeline and Cash Flow History). In a donut and in ranked bars, a part below zero is not
drawn: a line under the chart names it with its amount, "{part} {amount} is not shown". In a table, a card, and a
tooltip it is shown with its minus and has no share.

**Overview**

1. **KPI strip**, three cards:
   - **Net Savings**: the amount, the savings rate, and the change against the year before, a rise as the favorable
     change.
   - **Net Invested**: the amount, its percent of the net income, and the change against the year before.
   - **Cash Flow Structure**, two columns wide: two two-part bars, Net Income against Taxes & Fees (of the gross
     income) and Invested against Liquid Cash (of the net savings).
2. **Gross Income Breakdown**: `Donut` (default) or `Ranked Bars` of the five parts; the subtitle names the net
   income and the net savings with their percent of the gross income. Export PNG
   `cash-flow-breakdown-{year}-{currency}.png`.
3. **Cash Flow Waterfall**: Gross Income (with the note "Incomes + Dividends"), less Taxes, less Fees, Net Income,
   less Expenses, Net Savings; the toggle `Yearly Total` (default) and `Monthly Avg` (the whole months per month).
   Export PNG `cash-flow-waterfall-{mode}-{year}-{currency}.png`.

**Monthly Breakdown**

1. **Monthly Cash Flow Timeline**, full width: 12 stacked bars with the toggle of two modes; a month in progress at
   reduced opacity, future months blank, negative parts drawn below the zero axis, the savings rate in the tooltip. A
   bar is not a link. Export PNG `cash-flow-monthly-timeline-{mode}-{year}-{currency}.png`.
   - `Gross Income Split`: Expenses, Taxes & Fees, and Net Savings, with the dashed line of the monthly average of the gross income.
   - `Savings Deployment`: Invested and Liquid Cash, with the dashed line of the monthly average of the net
     savings.
2. **Monthly Cash Flow Breakdown**: a table of the months up to the end of the period with a bold Total row:
   Month (a month in progress with the badge `Partial`), Gross Income, Taxes, Fees, Net Income, Expenses, Net
   Savings, Savings Rate, Invested, Liquid Cash. Export CSV `cash-flow-monthly-{year}.csv`, with Commissions and
   Hidden Fees as columns of their own.

**History**

1. **Cash Flow History**: a stacked bar of the five parts per year of the year list; the selected year highlighted,
   the savings rate above a bar, the dashed run-rate of the gross income above a year in progress, and Net Savings
   and Savings Rate in the tooltip. Export PNG `cash-flow-history-{first year}-{last year}-{currency}.png`.
2. **Trends**: the grid of sparkline cards of `trends`: Gross Income, Taxes, Fees, Net Savings, Expenses, Invested,
   Liquid Cash. A rise is unfavorable for Taxes, Fees, and Expenses and favorable for the others. A card is not a
   link. Export PNG `cash-flow-trends-{first year}-{last year}-{currency}.png`.

### Components (`src/components/reports/`)

- `WaterfallChart` (new): steps that are totals or changes, each with a label, an amount, and a color; a change
  hangs from the total before it.
- `CategorySparklineItem` takes an optional `favorable` of its own, which wins over the one of the grid.
- `KpiStrip` cards, `DonutChart`, `RankedBarsChart`, `StackedBarChart`, `ReportTable`, `CategorySparklineGrid`,
  `ReportPeriodBar`, and `ReportSection` are used as they are otherwise.
- `src/styles/chart-colors.ts` gains the fixed series `expenses`, `taxes`, `fees`, `invested`, `liquidCash`,
  `grossIncome`, and `netSavings`, listed in `user-interface.md` 1.1, Chart Colors; `netIncome` is the one it has.

## Data model

None.

## Module shape

No new folder.

- `electron/services/cash-flow-reports.ts`, `electron/services/index.ts`, `electron/ipc/contract.ts`: `trends`, with
  its tests in `tests/unit/cash-flow-reports/` and in `tests/performance/cash-flow-reports.large.test.ts`.
- `src/pages/CashFlowReportPage.tsx`: the page, with `useReport`, `reportYears`, and `useReportExport`.
- `src/pages/reports/cash-flow-columns.ts`: the columns of the monthly table.
- `src/App.tsx`, `src/layout/menu.ts`: the new page and its menu item.
- `src/components/reports/`, `src/gallery/`: the new and the changed components, each in the gallery.
- Tests: `tests/component/pages/CashFlowReportPage.test.tsx`; `tests/component/layout/App.test.tsx` for the menu;
  `tests/component/reports/WaterfallChart.test.tsx` and `CategorySparklineGrid.test.tsx`.
- Docs: `docs/design/user-interface.md` gets Reports: Cash Flow, the menu item, its icon, and the new chart colors;
  `docs/reports.md` gets `trends`.

## Architecture map

None: the page joins `Pages`, and `cash-flow-reports` gains no dependency.

## Boundaries

- `src/README.md`: the page reaches the main process only through `window.api` and imports only types from `@ipc`
  and `@services`; `components/reports` takes props only, and Recharts stays inside it; every new or changed
  component is in the gallery in the same commit; colors through role classes and `chart-colors.ts`, values through
  `format/formatters.ts`.
- `user-interface.md` 4.7: the page never sums records and never converts; it may derive a display value from
  figures the backend returned, such as the taxes and the fees together as a part of the gross income.
- A number that adds up records of several pages of Data is not a link.
- `electron/README.md`, report services: `trends` only reads, takes its years from the caller, reads no table or
  view, and asks each owner once, as `history` does; it answers within the limit of `history`.
- This release is built after the Cash Flow Report Backend release and does not depend on the page of another
  report.
