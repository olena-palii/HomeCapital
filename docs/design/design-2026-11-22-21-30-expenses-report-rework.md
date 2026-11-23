# Design: Expenses Report Rework

Status: Approved (2026-11-22)

## Problem

The initial Expenses Report (`docs/design/user-interface.md` 6.1, PR #20) stacks four long sections on one scrolling page and leaves several usability and analytical gaps:

1. **Duplicate 11-column tables**: Expense Summary and Expense Monthly repeat the same rows and identical percentage columns back-to-back, forcing horizontal scroll while ~40-50% of numeric cells are noisy `0.00` / `0.0%`.
2. **Missing period and FX quality context**: `summary.period`, `monthlySummary.period.months`, and unconverted expenses (`rate_match = 'missing'`) are not shown in the UI.
3. **Weak visual links**: `ReportTable` omits category color dots even though `SummaryRow.color` is returned, `DonutChart` lacks legend-to-slice hover sync and cannot expand `Other`, and `Expense History` draws five crossing lines where a partial current year drops off like a crash.
4. **Untapped existing data**: SQLite already stores `date`, `mandatory`, `regular`, `description`, `original_currency`, and `rate_match`, and `ExpenseReportService` already implements `categoryHistory()`, yet none of these power monthly actuals, the 2x2 flexibility matrix, currency mix, top expenses, category trends, or drill-down to `Data -> Expenses`.

## Solution Overview

Replace the single scrolling stack on `Reports -> Expenses` with:

1. **Top context area** under the "Expenses Report" title:
   - **Report Period strip**: exact date range covered, monthly average whole-month divisor (e.g. `Jan-Oct, 10 whole months`), and active display currency.
   - **Unconverted notice** (shown only when `summary.unconverted.count > 0`): warning `MessageBox` naming the count and affected currencies, with a button linking to `Data -> Currencies`.
2. **Three tabs** using the existing `Tabs` component (`src/components/base/Tabs.tsx`):
   - **Overview**: 4-card KPI strip, dual-mode `Expenses by Category` (`Ranked Bars` / `Donut`), and a single unified `Expense Breakdown` table (`Yearly | Monthly Avg | Both`, `Compact | Detailed`, `% of Total | % of Category`) with expandable per-category drill-down.
   - **Insights**: actual 12-month `Monthly Spending Timeline`, `2x2 Spending Flexibility Matrix` (`Mandatory x Regular`), `Spending by Original Currency`, and `Largest Individual Expenses`.
   - **History**: upgraded `Expense History` stacked bar chart (with selected-year highlight, YoY deltas, and dashed annualized projection for a partial current year) and `Category History Over Years` small-multiples grid.
3. **Deep-linking to `Data -> Expenses`**: clicking drill-down links in Overview, Insights, or History opens `Data -> Expenses` in the same year with pre-applied filters (category, month, mandatory/regular flags, or original currency) and opens the filter panel so the active filter is immediately visible.

All numerical calculations (totals, averages, percentages, YoY deltas, annualized run-rate, quadrants, rankings) stay in `ExpenseReportService` (`user-interface.md` 4.7). No database schema changes are required.

---

## Backend Public Interface

### 1. `ReadRepository.sum` (`electron/db/repository.ts`, `electron/db/drizzle.ts`)

Extend `SumOptions` and `SumRow`:

```ts
export type SumOptions<T, K extends keyof T> = FilterOptions<T> & {
  column: keyof T;
  groupBy: readonly K[];
  yearOf?: keyof T;
  /** Group by 1-based calendar month (1..12) of a `YYYY-MM-DD` column. */
  monthOf?: keyof T;
};

export type SumRow<T, K extends keyof T> = Pick<T, K> & {
  year?: number;
  month?: number;
  sum: number | null;
  /** All matching rows in the group (including null `column`). */
  count: number;
  /** Matching rows in the group whose `column` is not null. */
  filled: number;
};
```

In `DrizzleReadRepository.sum()`:

- When `options.monthOf !== undefined`, select and group by `sql<number>\`cast(substr(${this.dbColumns[options.monthOf as string]}, 6, 2) as integer)\``as`month`.
- Always select `count: count()` and `filled: count(column)`.

### 2. `ExpenseReportService` (`electron/services/expense-reports.ts`)

#### Extended `SummaryRow` and `SummaryReport`

```ts
export type RateMatchCounts = {
  exact: number;
  nearest: number;
  cross: number;
  missing: number;
  /** Percentage of all expenses in the period that used an exact-day rate (0..100). */
  exact_percent: number;
};

export type QuadrantKey =
  | 'fixed_essentials' // mandatory: true,  regular: true
  | 'irregular_essentials' // mandatory: true,  regular: false
  | 'recurring_lifestyle' // mandatory: false, regular: true
  | 'one_off_discretionary'; // mandatory: false, regular: false

export type QuadrantCategory = {
  category_id: number;
  category: string;
  color: string | null;
  amount: number;
};

export type QuadrantSummary = {
  key: QuadrantKey;
  mandatory: boolean;
  regular: boolean;
  total: number;
  share: number;
  monthly_average: number;
  /** Top 3 categories contributing to this quadrant, amount descending. */
  top_categories: QuadrantCategory[];
};

export type SummaryRow = {
  category_id: number | null;
  category: string;
  color: string | null;
  count: number;
  total: number;
  total_percent: number;
  mandatory: number;
  mandatory_percent: number;
  mandatory_of_category: number;
  non_mandatory: number;
  non_mandatory_percent: number;
  non_mandatory_of_category: number;
  regular: number;
  regular_percent: number;
  regular_of_category: number;
  non_regular: number;
  non_regular_percent: number;
  non_regular_of_category: number;
  mandatory_regular: number;
  mandatory_non_regular: number;
  non_mandatory_regular: number;
  non_mandatory_non_regular: number;
};

export type SummaryReport = {
  period: DateRange;
  whole_months: MonthlyDateRange;
  /** True when `period.to` is earlier than Dec 31 of `period.from`'s year. */
  is_partial: boolean;
  rows: SummaryRow[];
  totals: SummaryRow;
  slices: DonutSlice[];
  /** Categories folded into the "Other" donut slice, largest first; empty when <= 10 slices. */
  other_categories: DonutSlice[];
  unconverted: { count: number; currencies: string[] };
  rate_matches: RateMatchCounts;
  quadrants: QuadrantSummary[];
  /** Annualized run-rate `(whole_months_total / whole_months.months) * 12` when `is_partial`, else `null`. */
  annualized_total: number | null;
  /** Total converted spending of the previous calendar year (same currency), or `null` when 0. */
  previous_year_total: number | null;
  /** YoY % vs `previous_year_total` (comparing `annualized_total` when partial, else `totals.total`), or `null`. */
  yoy_percent: number | null;
};
```

Notes:

- `count` on `SummaryRow` is the count of converted expenses (`filled`) in that category (and grand converted count on `totals`).
- `*_of_category` is `percentage(part, row.total)` (0 when `row.total === 0`). On the `totals` row, `*_of_category` equals `*_percent`.
- `MonthlySummaryReport` keeps its existing shape (`{ period: MonthlyDateRange; rows: SummaryRow[]; totals: SummaryRow }`); `count` on monthly rows stays the raw converted expense count in `period` (not divided by months).

#### New `monthlyTimeline(options: SummaryOptions): Result<MonthlyTimelineReport>`

```ts
export type MonthlyPoint = {
  /** 1..12 */
  month: number;
  total: number;
  mandatory: number;
  non_mandatory: number;
  regular: number;
  non_regular: number;
  count: number;
  /** True when `period.to` falls inside this month before its last day. */
  partial: boolean;
  /** True when this month starts after `period.to`. */
  future: boolean;
};

export type CategoryMonthly = {
  category_id: number;
  /** 12 monthly totals, index 0 = January .. index 11 = December. */
  months: number[];
};

export type MonthlyTimelineReport = {
  period: DateRange;
  whole_months: MonthlyDateRange;
  /** Whole-month average total (`whole_months_total / whole_months.months`). */
  average: number;
  /** 1..12 of the month with highest total (> 0), or `null` when empty. */
  peak_month: number | null;
  /** Always 12 entries (months 1..12). */
  points: MonthlyPoint[];
  by_category: CategoryMonthly[];
};
```

Implementation: one `view.sum` query with `groupBy: ['category_id', 'mandatory', 'regular']`, `monthOf: 'date'`. Filter out zero Unknown as in `summary`.

#### New `currencyMix(options: SummaryOptions): Result<CurrencyMixReport>`

```ts
export type CurrencyMixRow = {
  currency: string;
  amount: number;
  percent: number;
  count: number;
};

export type CurrencyMixReport = {
  period: DateRange;
  rows: CurrencyMixRow[];
  rate_matches: RateMatchCounts;
};
```

Implementation: one `view.sum` query with `groupBy: ['original_currency', 'rate_match']`. Rows include only currencies with `filled > 0`, sorted by `amount` descending then `currency` A->Z. `rate_matches` aggregates counts across all rows (including `missing`).

#### New `topExpenses(options: TopExpensesOptions): Result<TopExpenseRow[]>`

```ts
export type TopExpensesOptions = SummaryOptions & {
  category_id?: number;
  /** Default 5, clamped to 1..50. */
  limit?: number;
};

export type TopExpenseRow = {
  id: number;
  date: string;
  description: string | null;
  category_id: number;
  category: string;
  color: string | null;
  original_amount: number;
  original_currency: string;
  amount: number;
  mandatory: boolean;
  regular: boolean;
};
```

Implementation: `view.list` with `filter: { currency, ...(category_id !== undefined ? { category_id } : {}) }`, `ranges: [{ column: 'date', gte: from, lte: to }]`, `oneOf: [{ column: 'rate_match', values: ['exact', 'nearest', 'cross'] }]`, `sort: [{ column: 'amount', order: 'desc', nulls: 'last' }, { column: 'date', order: 'desc' }, { column: 'id', order: 'desc' }]`, `page: 1, size: limit`. Enriches with category `name` and `color`.

#### Enhanced `history(options: HistoryOptions)` and `categoryHistory(options: HistoryOptions)`

```ts
export type HistoryOptions = YearRange & {
  currency: string;
  /** Optional period of the latest/current year so partial-year run-rate is calculated in the backend. */
  current_period?: DateRange;
};

export type HistoryPoint = {
  year: number;
  total: number;
  mandatory: number;
  non_mandatory: number;
  regular: number;
  non_regular: number;
  /** YoY change vs the preceding year when the preceding year has total > 0, else `null`. */
  yoy_percent: number | null;
  /** True when `current_period` falls in this year and ends before Dec 31. */
  partial: boolean;
  /** Annualized run-rate for a partial year, else `null`. */
  annualized: number | null;
};

export type CategoryHistoryMeta = {
  category_id: number;
  category: string;
  color: string | null;
  /** Sum across all years in the range. */
  total: number;
  /** Growth % from first non-zero year to latest non-partial year (or latest year if only one), or `null`. */
  growth_percent: number | null;
};

export type CategoryHistory = {
  categories: CategoryHistoryMeta[];
  points: CategoryHistoryPoint[];
};
```

- `CategoryHistory.categories` stays sorted alphabetically by `category` in the service (matching `docs/reports.md` and existing tests), and includes `total` and `color` so the UI can rank top categories cleanly without re-summing points.

### 3. IPC Contract (`electron/ipc/contract.ts`)

Update `methods.expenseReports`:

```ts
expenseReports: [
  'summary',
  'monthlySummary',
  'monthlyTimeline',
  'currencyMix',
  'topExpenses',
  'history',
  'categoryHistory',
  'comparison',
],
```

---

## Frontend Design

### 1. Chart Colors (`src/styles/chart-colors.ts`)

Extend `chartSeriesColors` (all values from the Tailwind palette already used in `user-interface.md` 1.1):

```ts
export const chartSeriesColors = {
  other: '#8b929c',
  total: '#ff8c00',
  mandatory: '#dc2626',
  nonMandatory: '#fb923c',
  regular: '#2563eb',
  nonRegular: '#38bdf8',
  yearA: '#3b82f6',
  yearB: '#10b981',
  quadrantFixed: '#2563eb',
  quadrantIrregular: '#d97706',
  quadrantLifestyle: '#db2777',
  quadrantDiscretionary: '#16a34a',
} as const;
```

### 2. Report Components (`src/components/reports/`)

All components stay pure (props only, no `window.api`, role classes from `styles/index.css`, `font-*` text styles, `format/formatters.ts`, `lucide-react` icons).

#### `ReportSection` (`src/components/reports/ReportSection.tsx`)

- Add optional `subtitle?: string` (Caption `text-muted` below heading) and `controls?: ReactNode` (rendered in the title row next to the export button, hidden/outside the `capture` ref so PNG exports capture only the visualization).

#### `ReportPeriodBar` (`src/components/reports/ReportPeriodBar.tsx`)

- Props: `period: string`, `monthlyNote: string`, `currency: string`, `unconverted?: { count: number; currencies: string[]; onOpenCurrencies?: () => void }`.
- Renders a compact `surface-muted` bar (`border border-border rounded-lg px-4 py-2.5`) showing `Report Period: {from} - {to}`, `Monthly avg: {monthlyNote}`, and `Currency: {currency}`.
- When `unconverted && unconverted.count > 0`, renders a `warning` `MessageBox` directly below with the count (pluralized via `countOf`), affected currency codes, and an action link/button ("Sync rates on Currencies page") calling `onOpenCurrencies`.

#### `KpiStrip` (`src/components/reports/KpiStrip.tsx`)

- Responsive 1 -> 2 -> 4 column grid of `surface-muted` cards (`border border-border rounded-lg p-4`).
- Cards:
  1. `Total Spent` (or `YTD Total Spent` when partial): Display tabular amount, record count in Caption `text-muted`, and YoY delta (`ArrowUp`/`ArrowDown` in `danger`/`success`, where decrease is favorable for expenses).
  2. `Monthly Average`: Display tabular amount, `÷ {months} mo.` badge, and either `Projected full year: {compact}` (when partial) or `Avg per expense: {amount}`.
  3. `Mandatory Share`: percentage badge, amount, horizontal two-segment progress bar (`chartSeriesColors.mandatory` vs `border-strong`), and `Optional: {compact}` caption.
  4. `Regular Share`: percentage badge, amount, horizontal two-segment progress bar (`chartSeriesColors.regular` vs `border-strong`), and `One-off: {compact}` caption.

#### `DonutChart` (`src/components/reports/DonutChart.tsx`) — Enhanced

- Keep existing props backward compatible and add optional:
  - `otherSlices?: DonutSlice[]` (when provided, the `Other` slice label shows `Other ({count})` and clicking it toggles an inline breakdown box below the legend).
  - `onSelectSlice?: (key: string) => void` (called when clicking a non-Other slice or legend item).
- Behavior upgrades:
  - Hovering a slice or its legend row dims all other slices/rows to 30% opacity and updates the donut center text to that slice's compact amount and share %.
  - Each legend item shows `[ColorDot] [Name] [Compact Amount] [Share %]`.

#### `RankedBarsChart` (`src/components/reports/RankedBarsChart.tsx`)

- Props:
  ```ts
  export type RankedBarItem = {
    key: string;
    name: string;
    color: string;
    amount: number;
    share: number;
    /** Optional split portion (e.g. mandatory amount) when `showSplit` is true. */
    splitAmount?: number;
    count?: number;
  };
  export type RankedBarsChartProps = {
    items: RankedBarItem[];
    currencySymbol: string;
    showSplit?: boolean;
    splitLabels?: [string, string];
    onSelect?: (key: string) => void;
  };
  ```
- Renders one interactive row per category: color dot + truncated name (with tooltip), horizontal bar proportional to max item (solid + 35%-opacity split segment when `showSplit`), right-aligned amount + share %. Hover shows `ChartTooltip`; click calls `onSelect`.

#### `ReportTable` (`src/components/reports/ReportTable.tsx`) — Enhanced

- Extend `ReportColumn<Row>` (backward compatible):
  - `kind: 'text' | 'amount' | 'percent' | 'count' | 'shareBar'`
  - `color?: (row: Row) => string | null` (renders `ColorDot` before text cell)
  - `muteZero?: boolean` (renders `—` in `text-faint` for amounts/percentages equal to 0 on non-Total rows)
  - `sortable?: boolean` and `sortValue?: (row: Row) => string | number`
  - `barColor?: (row: Row) => string | null` (for `kind: 'shareBar'`, draws a 48px inline track next to the formatted percent)
- Extend `ReportTableProps<Row>`:
  - `rowKey?: (row: Row, index: number) => string`
  - `selectedKey?: string | null`
  - `onRowClick?: (row: Row) => void` (when set, rows get `cursor-pointer hover:bg-surface-muted` and selected row gets `bg-surface-subtle`)
  - `renderExpanded?: (row: Row) => ReactNode` (renders a full-width detail row immediately beneath the selected row, or below the table)
- Client-side sorting: clicking a `sortable` column header toggles descending/ascending (text starts ascending, numbers start descending) with `ChevronDown` / `ChevronUp` icons. `reportCsv()` exports rows in their current displayed order.

#### `StackedBarChart` (`src/components/reports/StackedBarChart.tsx`)

- Recharts `BarChart` component powering both **Monthly Spending Timeline** and **Expense History**:
  ```ts
  export type StackedBarSeries = {
    key: string;
    name: string;
    color: string;
  };
  export type StackedBarPoint = {
    key: string;
    label: string;
    values: Record<string, number>;
    total: number;
    partial?: boolean;
    future?: boolean;
    /** Optional dashed projection cap above the stacked bar (e.g. annualized YTD). */
    projectedTotal?: number | null;
    /** Optional badge label above the bar (e.g. "+7%"). */
    topLabel?: string;
    topLabelTone?: 'danger' | 'success' | 'muted';
    tooltipRows?: ChartTooltipRow[];
  };
  export type StackedBarChartProps = {
    series: StackedBarSeries[];
    points: StackedBarPoint[];
    currencySymbol: string;
    /** When true, Y axis shows 0-100% instead of currency amounts. */
    percentAxis?: boolean;
    /** Optional dashed horizontal reference line (e.g. whole-month average). */
    referenceLine?: { value: number; label: string };
    /** Key of the highlighted bar (e.g. selected year or peak month). */
    highlightedKey?: string;
    /** Optional right-side summary note in the legend row (e.g. Peak month). */
    summaryNote?: ReactNode;
    onBarClick?: (point: StackedBarPoint) => void;
  };
  ```
- Uses Recharts `BarChart`, `Bar` (`stackId="a"`), `ReferenceLine`, `ReferenceArea` (for `highlightedKey`), `CartesianGrid`, `XAxis`, `YAxis`, and `ChartTooltip`.
- For `projectedTotal`, draws a stacked transparent/dashed cap bar (`projectedDelta = Math.max(0, projectedTotal - total)`) with dashed stroke so partial years never look like a crash.

#### Insights & History Cards (`src/components/reports/`)

- `QuadrantMatrix.tsx`: 2x2 grid of 4 cards (`Fixed Essentials`, `Irregular Essentials`, `Recurring Lifestyle`, `One-off Discretionary`), showing amount, share %, monthly avg, top 3 category pills, and click action (`onOpenQuadrant(mandatory, regular)`).
- `CurrencyMixCard.tsx`: horizontal multi-segment currency bar + list of original currencies (amount, share %, tx count, clickable via `onOpenCurrency(code)`) + exact-day FX coverage footer.
- `TopExpensesCard.tsx`: ranked list of top expenses with date, category `ColorDot` + name, description (truncated with tooltip), original amount/currency when different from display currency, and converted amount.
- `CategorySparklineGrid.tsx`: 3-column responsive grid of compact cards; each renders category `ColorDot` + name, growth % badge, Recharts `AreaChart` sparkline (solid through completed years, dashed segment for partial current year, larger dot on `selectedYear`), first vs latest completed year amounts, and click action (`onOpenCategory(categoryId)`). Shows top 9 by total with a "Show all N categories" button when more exist.

### 3. Deep-Linking to `Data -> Expenses`

#### `ExpenseInitialFilter` (`src/pages/ExpensesPage.tsx`)

```ts
export type ExpenseInitialFilter = Partial<{
  month: Month;
  category_id: string[];
  mandatory: 'all' | 'yes' | 'no';
  regular: 'all' | 'yes' | 'no';
  original_currency: string[];
}>;
```

- `useDataPage(config, scope, initialFilters?)`: initializes `filters` state to `{ ...defaultFilters, ...initialFilters }`. Because `filtersChanged` compares `filters` against `defaultFilters`, the Filters accent dot activates automatically and Reset restores `defaultFilters`.
- `DataPage` and `DataToolbar`: accept optional `initialFilters` and `initialFiltersOpen?: boolean` (when `initialFilters` has any key, `DataToolbar` opens the filter panel on mount so the user immediately sees the active filter chips/controls).
- `App.tsx`:
  - Holds `const [expensesFilter, setExpensesFilter] = useState<ExpenseInitialFilter | undefined>(undefined)`.
  - Helper `openExpenses = (filter?: ExpenseInitialFilter) => { setExpensesFilter(filter); open('data/expenses'); }`.
  - When `open(next)` navigates to any page other than `data/expenses`, clears `setExpensesFilter(undefined)`.
  - Passes `onOpenExpenses={openExpenses}` and `onOpenCurrencies={() => open('data/currencies')}` to `ExpensesReportPage`.
  - Passes `initialFilters={expensesFilter}` to `ExpensesPage`.
  - Because `switchYearSelectionType` in `src/layout/years.ts` preserves the numeric year when moving from `report` to `data`, opening `Data -> Expenses` keeps the report's selected year automatically.

### 4. `ExpensesReportPage` (`src/pages/ExpensesReportPage.tsx`)

- Uses `useReport([year, currency], { summary, monthly, timeline, currencyMix, topExpenses, history, categoryHistory })` so every section loads cleanly with independent error/empty/loading states and refreshes on `onDataChanged`.
- Note: `topExpenses` for the Insights tab loads the top 5 overall expenses for the period; when a category row is expanded in Overview's drill-down, `ExpensesReportPage` fetches `window.api.expenseReports.topExpenses({ ...period, currency, category_id, limit: 5 })` on demand (cached per `[year, currency, category_id]`) so opening the page does not make N per-category queries upfront.
- Layout:
  1. `ReportPage` title `"Expenses Report"` + `RefreshPill`.
  2. `ReportPeriodBar` (above tabs so period & unconverted warning stay visible across all three tabs).
  3. `Tabs` with values `'overview' | 'insights' | 'history'` and labels `Overview`, `Insights`, `History`.
  4. Tab contents:
     - **Overview**: `KpiStrip` -> `ReportSection("Expenses by Category")` (`RankedBarsChart` / `DonutChart` + `Export PNG`) -> `ReportSection("Expense Breakdown")` (unified `ReportTable` + inline category drill-down drawer + `Export CSV`).
     - **Insights**: `ReportSection("Monthly Spending Timeline")` (`StackedBarChart` + `Export PNG`) -> 2-column grid with `ReportSection("Spending Flexibility Matrix")` (`QuadrantMatrix`) on the left and `ReportSection("Spending by Original Currency")` (`CurrencyMixCard`) + `ReportSection("Largest Expenses")` (`TopExpensesCard`) on the right.
     - **History**: `ReportSection("Expense History")` (`StackedBarChart` + `Export PNG`) -> `ReportSection("Category History")` (`CategorySparklineGrid` + `Export PNG`).

## Boundaries

- `src/components/reports/` remains completely decoupled from `window.api`, `App`, and backend service types (props only).
- Recharts is imported only inside `src/components/reports/`.
- Radix UI stays inside `src/components/base/` (`Tabs`, `ToggleGroup`, `Checkbox`, `Tooltip`).
- All formatting goes through `src/format/formatters.ts` and `countOf`.
- Every new/updated component is demonstrated in `src/gallery/pages/Reports.tsx`.
