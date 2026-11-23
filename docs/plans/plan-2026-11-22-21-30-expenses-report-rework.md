# Plan: Expenses Report Rework

Status: Approved (2026-11-22)

## Reference

- Design: [design-2026-11-22-21-30-expenses-report-rework.md](../design/design-2026-11-22-21-30-expenses-report-rework.md)
- UI Guide: [user-interface.md](../design/user-interface.md) (sections 1.1, 4.7, 6.1)
- Backend Spec: [reports.md](../reports.md)
- Renderer Rules: [src/README.md](../../src/README.md)

## Execution Strategy (Parallel Waves)

Tasks inside the same wave touch completely disjoint files and can be executed in parallel by separate agents (including lightweight models for self-contained Wave 2 component tasks).

```
Wave 1 (Foundations - 2 parallel tasks)
  ├── Task 1A: DB sum() + ExpenseReportService + IPC contract + unit tests
  └── Task 1B: Chart colors + ReportSection slots + DataPage/ExpensesPage initialFilters plumbing

Wave 2 (Pure Report Components - 5 parallel tasks, all in src/components/reports/)
  ├── Task 2A: ReportPeriodBar + KpiStrip (+ component tests)
  ├── Task 2B: Enhanced DonutChart + RankedBarsChart (+ component tests)
  ├── Task 2C: Enhanced ReportTable (color dots, share bars, muted zeros, sort, expandable row) (+ tests)
  ├── Task 2D: StackedBarChart (Recharts: monthly timeline & multi-year history) (+ tests)
  └── Task 2E: QuadrantMatrix + CurrencyMixCard + TopExpensesCard + CategorySparklineGrid (+ tests)

Wave 3 (Integration & Gallery - 2 tasks, 3A then 3B or single coordinator pass)
  ├── Task 3A: components/reports/index.ts, expense-columns.ts, ExpensesReportPage.tsx, App.tsx, shell-api.ts, page & App tests
  └── Task 3B: src/gallery/pages/Reports.tsx + tests/component/gallery.test.tsx

Wave 4 (Verification)
  └── Full typecheck, lint, unit tests, component tests
```

---

## Wave 1: Foundations

### Task 1A: Backend Repository, `ExpenseReportService`, IPC Contract, and Unit Tests

**Read first**:

- `electron/db/repository.ts`
- `electron/db/drizzle.ts`
- `electron/services/expense-reports.ts`
- `electron/ipc/contract.ts`
- `tests/unit/reports/helpers.ts`, `reports.summary.test.ts`, `reports.category-history.test.ts`, `reports.history.test.ts`

**Files to modify**:

1. `electron/db/repository.ts`: add `monthOf?: keyof T` to `SumOptions`; add `month?: number`, `count: number`, `filled: number` to `SumRow`.
2. `electron/db/drizzle.ts`: implement `monthOf` (`cast(substr(col, 6, 2) as integer)`) and select `count: count()`, `filled: count(column)` in `DrizzleReadRepository.sum()`.
3. `electron/services/expense-reports.ts`:
   - Extend `SummaryRow` and `SummaryReport` per design (`count`, 4 quadrants, `*_of_category`, `whole_months`, `is_partial`, `other_categories`, `unconverted`, `rate_matches`, `quadrants`, `annualized_total`, `previous_year_total`, `yoy_percent`).
   - Add `monthlyTimeline(options)`, `currencyMix(options)`, `topExpenses(options)`.
   - Extend `history(options)` (`current_period?`, `yoy_percent`, `partial`, `annualized`) and `categoryHistory(options)` (`color`, `total`, `growth_percent`).
4. `electron/ipc/contract.ts`: add `'monthlyTimeline'`, `'currencyMix'`, `'topExpenses'`, `'categoryHistory'` to `methods.expenseReports`.
5. Unit tests:
   - Update `tests/unit/reports/reports.summary.test.ts`, `reports.history.test.ts`, `reports.category-history.test.ts`, `tests/unit/ipc/handlers.test.ts` (if handler count/list is asserted).
   - Add `tests/unit/reports/reports.timeline.test.ts`, `reports.currency-mix.test.ts`, `reports.top-expenses.test.ts`.

**Verify**:

- `npx vitest run tests/unit/reports tests/unit/db tests/unit/ipc`

---

### Task 1B: Chart Colors, `ReportSection` Header Slots, and `Data -> Expenses` Initial Filter Plumbing

**Read first**:

- `src/styles/chart-colors.ts`
- `src/components/reports/ReportSection.tsx`
- `src/components/data/DataToolbar.tsx`
- `src/pages/data/useDataPage.ts`
- `src/pages/data/DataPage.tsx`
- `src/pages/ExpensesPage.tsx`
- `tests/component/reports/ReportSection.test.tsx`
- `tests/component/pages/ExpensesPage.test.tsx`

**Files to modify**:

1. `src/styles/chart-colors.ts`: add `nonMandatory`, `nonRegular`, `quadrantFixed`, `quadrantIrregular`, `quadrantLifestyle`, `quadrantDiscretionary`, and update `other` to `#8b929c` (matching `user-interface.md` 1.1).
2. `src/components/reports/ReportSection.tsx`: add optional `subtitle?: string` and `controls?: ReactNode` rendered in the header outside the `capture` div.
3. `src/pages/data/useDataPage.ts`: accept optional `initialFilters?: Partial<TFilter>` third parameter; initialize `filters` with `{ ...defaultFilters, ...initialFilters }`.
4. `src/components/data/DataToolbar.tsx`: accept optional `initialOpen?: boolean` on `toolbar.filters` so the filter panel opens automatically when navigated to with pre-applied filters.
5. `src/pages/data/DataPage.tsx`: accept optional `initialFilters?: Partial<TFilter>`, pass to `useDataPage`, and set `initialOpen: Boolean(initialFilters && Object.keys(initialFilters).length > 0)`.
6. `src/pages/ExpensesPage.tsx`: export `ExpenseInitialFilter`, accept optional `initialFilters?: ExpenseInitialFilter`, pass through to `DataPage`.
7. Tests:
   - `tests/component/reports/ReportSection.test.tsx`: test `subtitle` and `controls` rendering (and that `controls` are outside the PNG capture node).
   - `tests/component/pages/ExpensesPage.test.tsx`: test opening with `initialFilters` (e.g. `{ category_id: ['1'], month: '3' }`) sends the filtered query on first load, opens the filter panel, shows the changed dot, and Reset clears it.

**Verify**:

- `npx vitest run --project component tests/component/reports/ReportSection.test.tsx tests/component/pages/ExpensesPage.test.tsx`

---

## Wave 2: Pure Report Components (5 Parallel Tasks)

All Wave 2 tasks follow [src/README.md](../../src/README.md): role color classes from `src/styles/index.css`, `font-*` text styles, `src/format/formatters.ts`, `lucide-react` icons, no `window.api` imports, no `console.error`/`console.warn` in tests.

### Task 2A: `ReportPeriodBar` and `KpiStrip`

**Read first**: `src/styles/index.css`, `src/format/formatters.ts`, `src/components/base/MessageBox.tsx`, `src/components/base/TextButton.tsx`, `src/styles/chart-colors.ts`

**Files to create**:

- `src/components/reports/ReportPeriodBar.tsx`
- `src/components/reports/KpiStrip.tsx`
- `tests/component/reports/ReportPeriodBar.test.tsx`
- `tests/component/reports/KpiStrip.test.tsx`

**Behaviors to test**:

1. `ReportPeriodBar` displays period dates, monthly divisor note, currency, and hides the warning box when `unconverted.count === 0`.
2. When `unconverted.count > 0`, displays pluralized warning ("1 expense" / "3 expenses"), currency codes, and fires `onOpenCurrencies` on clicking the action link.
3. `KpiStrip` renders all 4 cards with formatted amounts, YoY delta arrow/tone (`danger` for increase, `success` for decrease, hidden when `yoyPercent === null`), partial-year projected run-rate vs full-year average per expense, and Mandatory/Regular progress bars.

**Verify**: `npx vitest run --project component tests/component/reports/ReportPeriodBar.test.tsx tests/component/reports/KpiStrip.test.tsx`

---

### Task 2B: Enhanced `DonutChart` and New `RankedBarsChart`

**Read first**: `src/components/reports/DonutChart.tsx`, `src/components/reports/ChartTooltip.tsx`, `src/components/reports/ColorDot.tsx`, `tests/component/reports/DonutChart.test.tsx`

**Files to create/modify**:

- `src/components/reports/DonutChart.tsx`:
  - Add legend-to-slice cross-hover dimming and live center readout on hover.
  - Display compact amount next to share % in legend rows.
  - Accept optional `otherSlices?: DonutSlice[]` and `onSelectSlice?: (key: string) => void`; clicking `Other` expands/collapses an inline list of `otherSlices`.
- `src/components/reports/RankedBarsChart.tsx`:
  - Proportional horizontal bars with optional `showSplit` (solid + 35%-opacity split segment), `ChartTooltip` on hover, and `onSelect` on click.
- `tests/component/reports/DonutChart.test.tsx`: update and add tests for hover sync, legend compact amount, and expandable `Other (N)`.
- `tests/component/reports/RankedBarsChart.test.tsx`: test bar ordering, split mode legend/segments, tooltip, and click callback.

**Verify**: `npx vitest run --project component tests/component/reports/DonutChart.test.tsx tests/component/reports/RankedBarsChart.test.tsx`

---

### Task 2C: Enhanced `ReportTable`

**Read first**: `src/components/reports/ReportTable.tsx`, `src/components/reports/report-csv.ts`, `src/components/reports/ColorDot.tsx`, `tests/component/reports/ReportTable.test.tsx`

**Files to modify**:

- `src/components/reports/ReportTable.tsx`:
  - Support `kind: 'count' | 'shareBar'` in addition to `'text' | 'amount' | 'percent'`.
  - Support `color?: (row: Row) => string | null` (renders `ColorDot`), `muteZero?: boolean` (shows `—` in `text-faint` for 0 on non-Total rows), `sortable?: boolean`, `sortValue?: (row: Row) => string | number`.
  - Support `rowKey`, `selectedKey`, `onRowClick`, `renderExpanded` (renders expanded drill-down row spanning all columns).
  - Keep backward compatibility for existing callers without sort/click/expanded props.
- `src/components/reports/report-csv.ts`: handle `count` and `shareBar` kinds cleanly (count as integer string, shareBar as 1-decimal percentage).
- `tests/component/reports/ReportTable.test.tsx`: keep existing behaviors green and add tests for `ColorDot`, `muteZero`, `shareBar`, column sorting, row click selection, and `renderExpanded`.

**Verify**: `npx vitest run --project component tests/component/reports/ReportTable.test.tsx`

---

### Task 2D: `StackedBarChart` (Monthly Timeline and Multi-Year History)

**Read first**: `src/components/reports/LineChart.tsx`, `src/components/reports/ChartTooltip.tsx`, `src/styles/chart-colors.ts`, `src/styles/popups.ts`

**Files to create**:

- `src/components/reports/StackedBarChart.tsx`:
  - Recharts `BarChart` with stacked `Bar` series, optional dashed `projectedTotal` cap bar for partial years, optional `ReferenceLine` (whole-month average), optional `ReferenceArea` (selected year highlight), `percentAxis` formatting, custom top labels (YoY % / projected label), `ChartTooltip`, legend row with optional `summaryNote`, and `onBarClick`.
- `tests/component/reports/StackedBarChart.test.tsx`: test stacked series rendering, percent axis mode, reference line, projected partial bar, highlighted bar, tooltip, and click handler.

**Verify**: `npx vitest run --project component tests/component/reports/StackedBarChart.test.tsx`

---

### Task 2E: `QuadrantMatrix`, `CurrencyMixCard`, `TopExpensesCard`, and `CategorySparklineGrid`

**Read first**: `src/components/reports/ColorDot.tsx`, `src/components/reports/ChartTooltip.tsx`, `src/format/formatters.ts`, `src/styles/chart-colors.ts`, `src/components/base/TextButton.tsx`

**Files to create**:

- `src/components/reports/QuadrantMatrix.tsx` + `tests/component/reports/QuadrantMatrix.test.tsx`
- `src/components/reports/CurrencyMixCard.tsx` + `tests/component/reports/CurrencyMixCard.test.tsx`
- `src/components/reports/TopExpensesCard.tsx` + `tests/component/reports/TopExpensesCard.test.tsx`
- `src/components/reports/CategorySparklineGrid.tsx` + `tests/component/reports/CategorySparklineGrid.test.tsx`

**Behaviors to test**:

1. `QuadrantMatrix`: 4 labeled quadrants with totals, share %, monthly avg, top category pills, and click callback with `(mandatory, regular)`.
2. `CurrencyMixCard`: stacked bar segments, currency rows with count/amount/share, exact-rate coverage footer, and currency click callback.
3. `TopExpensesCard`: ranked rows with date, category dot/name, description (cut with tooltip when long), original amount/currency when distinct, converted amount, and empty state when list is empty.
4. `CategorySparklineGrid`: renders up to 9 cards by default with Recharts `AreaChart`, growth % badge, dashed segment for partial year, selected-year highlight, "Show all" toggle when > 9 categories, and click callback.

**Verify**: `npx vitest run --project component tests/component/reports/QuadrantMatrix.test.tsx tests/component/reports/CurrencyMixCard.test.tsx tests/component/reports/TopExpensesCard.test.tsx tests/component/reports/CategorySparklineGrid.test.tsx`

---

## Wave 3: Page Integration, App Deep-Linking, and Gallery

### Task 3A: `ExpensesReportPage`, `App`, `expense-columns`, and Tests

**Read first**:

- `src/components/reports/index.ts`
- `src/pages/reports/expense-columns.ts`
- `src/pages/ExpensesReportPage.tsx`
- `src/App.tsx`
- `tests/component/layout/shell-api.ts`
- `tests/component/pages/ExpensesReportPage.test.tsx`
- `tests/component/layout/App.test.tsx`

**Files to modify**:

1. `src/components/reports/index.ts`: export all new Wave 2 components and types.
2. `src/pages/reports/expense-columns.ts`: build unified columns supporting `mode: 'yearly' | 'monthly' | 'both'`, `density: 'compact' | 'detailed'`, `percentBase: 'total' | 'category'`, with `ColorDot`, `shareBar`, `muteZero`, `sortable`, and `Count`.
3. `src/pages/ExpensesReportPage.tsx`:
   - Accept `scope`, `onOpenExpenses(filter)`, `onOpenCurrencies()`.
   - Load `summary`, `monthly`, `timeline`, `currencyMix`, `topExpenses`, `history`, `categoryHistory` via `useReport`.
   - Render `ReportPeriodBar` above `Tabs` (`Overview`, `Insights`, `History`).
   - Wire all three tabs, interactive controls (`ToggleGroup`, `Checkbox`), on-demand category drill-down (`topExpenses` by `category_id` + 12-month mini-bars from `timeline.by_category`), PNG/CSV exports, and deep-link callbacks.
4. `src/App.tsx`: manage `expensesFilter` state, pass `onOpenExpenses` and `onOpenCurrencies` to `ExpensesReportPage`, pass `initialFilters={expensesFilter}` to `ExpensesPage`, clear `expensesFilter` when leaving `data/expenses`.
5. `tests/component/layout/shell-api.ts`: update `noTotals` and default `expenseReports` stubs (`summary`, `monthlySummary`, `monthlyTimeline`, `currencyMix`, `topExpenses`, `history`, `categoryHistory`).
6. `tests/component/pages/ExpensesReportPage.test.tsx`: rewrite/expand for Overview, Insights, History tabs, KPI strip, unconverted warning, mode toggles, category drill-down, exports, loading/empty/error states, and deep-link callbacks.
7. `tests/component/layout/App.test.tsx`: test navigating from `Reports -> Expenses` (category drill-down, month click, currency click, or unconverted warning) to `Data -> Expenses` (with filters applied and year preserved) and `Data -> Currencies`.

**Verify**: `npx vitest run --project component tests/component/pages/ExpensesReportPage.test.tsx tests/component/layout/App.test.tsx`

---

### Task 3B: Gallery Stories and Gallery Tests

**Read first**: `src/gallery/pages/Reports.tsx`, `tests/component/gallery.test.tsx`

**Files to modify**:

1. `src/gallery/pages/Reports.tsx`: add gallery sections for `ReportPeriodBar`, `KpiStrip`, `RankedBarsChart`, enhanced `DonutChart` (with `Other` expansion), enhanced `ReportTable` (sortable, muted zeros, expanded row), `StackedBarChart` (monthly timeline + multi-year history + 100% share), `QuadrantMatrix`, `CurrencyMixCard`, `TopExpensesCard`, and `CategorySparklineGrid`.
2. `tests/component/gallery.test.tsx`: assert the new Reports gallery sections render without console errors.

**Verify**: `npx vitest run --project component tests/component/gallery.test.tsx`

---

## Wave 4: Full Verification

Run in `.claude/worktrees/expense-reports-rework`:

1. `npm run typecheck`
2. `npm run lint`
3. `npm test` (unit + component suites)

## Out of Scope

- `Reports -> Comparison -> Expenses` (separate Release: Expense Comparison).
- Reworking non-expense reports (Incomes, Investments, Capital).
- Exporting the Insights 2x2 matrix or Top Expenses list as CSV.
