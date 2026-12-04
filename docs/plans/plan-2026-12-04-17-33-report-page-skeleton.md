Status: Approved (2026-12-04)

# Plan — Report Page Skeleton

A refactor: what the user sees does not change. The six report pages (Expenses, Incomes, Taxes & Fees, Investments,
Cash Flow, Capital) repeat the same frame, the same loading code, and the same mapping of data to chart props. This plan
moves what they share into `src/pages/reports/` and `src/components/reports/` in small steps inside one pull request,
with the page tests as the safety net.

## Reference

- [user-interface.md 4.7](../design/user-interface.md#47-report-page): the report page this plan keeps as is.
- [src/README.md](../../src/README.md): the import rules the new files follow.

## Target shapes

### 1. One loading helper: `useYearReport`

`src/pages/reports/useYearReport.ts`, on top of `useReport`. It asks `years.list` once per load instead of once per
call, stamps every answer with the currency it was asked in, and gives the ranges of the open year. It replaces, in
every page: `WithCurrency`, `PeriodMeta`, `keepCurrency`, `yearSummary` / `yearPeriod` / `withCurrency`, `scopeKey`,
and the request counters around `setPeriodMeta`.

```ts
export type WithCurrency<T> = T & { symbol: string; currency: string };

/** What every call of a load gets: the ranges of the selected year, resolved once. */
export type YearRequest = {
  period: YearPeriod;
  range: YearRange;
  latestPeriod: YearPeriod;
  partialYear: number | null;
  /** `{ from, to, currency }` of the selected year. */
  yearOptions: DateRange & { currency: string };
  /** `{ from, to, currency, current_period }` over every year of the list. */
  historyOptions: YearRange & { currency: string; current_period: DateRange };
};

export function useYearReport<T extends Record<string, object>>(
  scope: ReportScope,
  calls: {
    [K in keyof T]: { load: (request: YearRequest) => Promise<Result<T[K]>>; isEmpty: (data: T[K]) => boolean };
  },
): Report<{ [K in keyof T]: WithCurrency<T[K]> }> & {
  /** `${year}-${currency}`: the key of what depends on the scope (selection, caches). */
  scopeKey: string;
  /** The ranges of the open year, once the year list is read. */
  years: Pick<YearRequest, 'period' | 'range'> | null;
};
```

A page then reads:

```ts
const report = useYearReport(scope, {
  summary: { load: (r) => window.api.expenseReports.summary(r.yearOptions), isEmpty: (s) => s.rows.length === 0 },
  history: {
    load: (r) => window.api.expenseReports.history(r.historyOptions),
    isEmpty: (h) => h.every((p) => p.total === 0),
  },
});
```

`useReport` gets two additions for this: an optional step that runs once per load and whose result every loader of that
load receives, and `answered`, the last answer of each call for the open year and currency, also when it is empty. A
page takes the period of its period bar from `report.answered.summary`. Capital builds its own options of the history
call from the request, because it sends `current_period` only for a year that is not whole.

### 2. One frame: `ReportFrame`

`src/pages/reports/ReportFrame.tsx`: `ReportPage`, the period bar, the tabs, the single empty state of a tab, and the
export alert. It replaces the 19 copies of the empty tab block and the repeated `ReportPeriodBar` wiring.

```tsx
<ReportFrame
  title="Expenses Report"
  report={report}
  onRefresh={handleRefresh}
  periodBar={periodBarOf(summaryShown, { onOpenCurrencies })}
  tabsLabel="Expenses report sections"
  tabs={REPORT_TABS}
  tab={tab}
  onTabChange={setTab}
  emptyTabs={{ overview: overviewEmpty, insights: insightsEmpty, history: historyEmpty }}
  emptyText={`No data available for ${year}`}
  exportAlert={exporter.alert}
>
  {tab === 'overview' && <>...</>}
  {tab === 'insights' && <>...</>}
  {tab === 'history' && <>...</>}
</ReportFrame>
```

`periodBarOf` in `report-helpers.ts` builds the props of `ReportPeriodBar` from a summary (period, whole months,
unconverted records with their noun), so a page only adds what is its own (Capital: taxes due note, portfolio warnings).

### 3. Section export in one line

`useReportExport` returns the props of a section, so a section no longer repeats its key three times:

```tsx
<ReportSection title="Monthly Spending Timeline" {...exporter.pngOf('timeline', `expense-monthly-timeline-${year}-${currency}.png`)} ...>
<ReportSection title="Expense Breakdown" {...exporter.csvOf('breakdown', `expense-breakdown-${year}.csv`, () => reportCsv(columns, rows, total, sort))} ...>
```

### 4. One row drill-down hook: `useRowDrilldown`

`src/pages/reports/useRowDrilldown.ts`: the expanded row of a breakdown table, kept per scope, and the scroll that
brings it into view when a chart selects it. It replaces `selection`, `pendingScrollKey`, and
`scrollToExpandedCategory` in Expenses, Incomes, and Taxes & Fees. Investments keeps its own, because its expanded row
belongs to a holdings group.

```ts
const { attach, ...drilldown } = useRowDrilldown(report.scopeKey, (key) => cache[key] !== undefined);
// attach               -> the ref of the element around the table
// drilldown.key        -> the expanded row of this scope, or null
// drilldown.toggle(key), drilldown.selectFromChart(key), drilldown.close()
```

### 5. Shared mapping of data to chart props

In `src/pages/reports/`:

- `trendItems(rows, meta, selectedYear)`: the three identical functions of Cash Flow, Investments, and Taxes & Fees.
- `historyLabels(point, symbol, favorable)`: the "Est." and year-over-year label of a history bar and its tooltip rows,
  the same in Expenses and Incomes.
- One list of `RankedBarItem` feeds both the donut and the ranked bars of a section, instead of two maps per group
  (Cash Flow, Taxes & Fees, Capital, Investments).
- `monthBars(months)` and `recordsNote(count, noun, total, symbol)`: the props of a record drill-down.

In `src/format/formatters.ts`: `formatSignedPercent`, `formatSignedAmount`, `formatSignedCompactAmount`. They replace the
19 inline `> 0 ? '+' : ''` and the local `signedAmount` / `signedCompact` of Capital.

### 6. Drill-downs become components

`src/components/reports/RowDrilldown.tsx`, drawn from props:

- `RecordDrilldown` with its bars of twelve months as `MonthBars`: replaces `CategoryDrillDown` (Expenses) and
  `IncomeRowDrillDown` (Incomes).
- `ShareDrilldown`, the parts of a row with amount and share: replaces `TaxTypeDrillDown` and `FeeTypeDrillDown`.
- `PaidExpectedDrilldown`: replaces `TaxesDueDrillDown`.

They have gallery entries and a component test, as the README asks of every component.

## Steps

Each step leaves every test green. A page test changes only where a step says so.

1. `formatSigned*` in `format/formatters.ts` with unit tests; pages and components use them.
2. `trendItems`, then `historyLabels`, each with unit tests in `tests/unit/renderer/`, then one list for the donut and
   the bars, each adopted by its pages in the same step.
3. `useReport` runs an optional step once per load and keeps `answered` → `useReport.test.tsx`.
4. `useYearReport` with its own test (`years.list` once per load, the currency of the answer, the period of the open
   scope only). Adopted one page at a time: Cash Flow, Taxes & Fees, Incomes, Expenses, Investments, Capital.
5. `exporter.pngOf` / `csvOf`; adopted one page at a time.
6. `periodBarOf` and `ReportFrame` with a component test (period bar, tabs, the empty state of the open tab, the
   alert). Adopted one page at a time.
7. `useRowDrilldown` with a component test; adopted in Expenses, Incomes, Taxes & Fees.
8. `MonthBars` and `RecordDrilldown`, then `ShareDrilldown` and `PaidExpectedDrilldown` for Taxes & Fees, with
   gallery entries and a test.
9. Year Comparison takes `pngOf`; it keeps `useTabReport` and its own tabs, because it loads a tab when it is opened
   and keeps every opened tab mounted.
10. The page tests of what the shared pieces now own are removed from every page but Expenses, which stays the
    end-to-end proof: the reload on a change of year or currency with the refresh pill (Incomes, Cash Flow, Capital,
    Investments, Taxes & Fees) and the unconverted warning alone (Cash Flow).
11. README of `src/`: the new files of `pages/reports/`.

## Behaviors to test

New tests, each for a new shared piece:

1. `a signed percent, amount, and compact amount carry + only above zero` → `tests/unit/renderer/formatters.test.ts`.
2. `trend items take their endpoints from whole years and their name, color, and direction from the meta` →
   `tests/unit/renderer/reports/report-helpers.test.ts`.
3. `a partial year is labeled with its estimate, a whole year with its change, colored by the favorable direction` →
   the same file.
4. `the step before a load runs once and every loader of that load gets its result` →
   `tests/component/pages/reports/useReport.test.tsx`.
5. `a load asks the year list once and every answer keeps the currency it was asked in` →
   `tests/component/pages/reports/useYearReport.test.tsx`.
6. `the period of an earlier scope is never shown for the open one` → the same file.
7. `the open tab shows one empty state instead of its sections when it is empty` →
   `tests/component/pages/reports/ReportFrame.test.tsx`.
8. `a row selected from a chart is expanded and scrolled into view once its content is ready; a change of scope closes it`
   → `tests/component/pages/reports/useRowDrilldown.test.tsx`.
9. `the drill-down of a category shows its months and its largest records, a spinner while they load, and an error
when they fail` → `tests/component/reports/RowDrilldown.test.tsx`.
10. `the parts of a row are listed with amount and share`, `what is paid is shown against what is expected` → the same
    file.

The page tests stay as they are until step 10 and must pass after every step.

## What changes for the user

Nothing by intent. One place where the pages differ today and the shared code makes them the same: Expenses keeps
the period of the year it left when the summary of the new year fails; the other five pages drop it. With
`useYearReport` Expenses drops it too.

## Out of scope

- Unused code: `LineChart`, the monthly fields of the comparison backend, `chartSeriesColors.yearA` / `yearB`.
- Calculations that belong to the backend (shares after a filter, donut totals, averages per record, paid percent).
- Shared parts of the five spotlight cards.
- The endpoints of the trend sparklines of Expenses, which differ from the other pages.
- The row drill-down of Investments and the file names of exports that depend on loaded data.
- Splitting the page tests into one behavior per test, shared test data, the gallery file of reports.
- The small repeated helpers of the backend report services.
