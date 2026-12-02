Status: Approved (2026-12-02)

# Design — Year Comparison Backend

## Problem

The Year Comparison page puts two periods side by side in three tabs: the cash flow, the capital, and the expenses.
The expenses already have their comparison. This release adds the backend of the other two tabs and what the
expenses tab still lacks: the three expense indicators and the shift of the shares.

## Public interface

In every comparison `first` is the base (Year A) and `second` is the compared one (Year B). No answer says whether a
change is good or bad.

### `ComparisonReportService` (new, in `electron/services/comparison-reports.ts`)

Built by `createServices` as `comparisonReports`. Both methods take `ComparisonOptions`, only read, and answer a
`Result` with the issues of `comparisonIssues`. The service reads no view: every figure comes from the report that
owns it.

- `cashFlow(options: ComparisonOptions): Result<CashFlowComparison>`
- `capital(options: ComparisonOptions): Result<CapitalComparison>`

#### Shared rules

- **Change.** `amount = second - first`. `percent` is the amount as a percentage of `first`, and `null` when `first`
  is not above 0.
- **Share shift.** The share of the second side less the share of the first, in percentage points; `null` when
  either share is `null`.
- **Sides.** A side is its range as asked, with the range narrowed to its whole months (`wholeMonths`), as in the
  comparison of the expenses.
- What has no rate counts as 0; each side names it in `unconverted`.

#### Cash flow

- The figures of a side are `CashFlowReportService.totals` of its range.
- **Rows**, in this order: `gross_income`, `taxes`, `fees`, `expenses`, `net_invested`, `net_savings`, `liquid_cash`.
  A row has the totals of the two sides with their change, and the averages per month with their change.
- **Average per month** of a side is `CashFlowReportService.totals` of its whole months divided by their number; a
  side without a whole month is averaged over itself and the months it touches, as `wholeMonths` gives them.
- **Share of gross.** The parts `expenses`, `taxes`, `fees`, `net_invested`, `liquid_cash` of each side, in this
  order, as shares of what is above zero among them (`shareOf`), with their shift. A part that is not above zero has
  no share.

```ts
type Change = { amount: number; percent: number | null };
type ComparisonSide = DateRange & { monthly: MonthlyDateRange }; // of the expenses comparison
type CashFlowComparisonKey =
  'gross_income' | 'taxes' | 'fees' | 'expenses' | 'net_invested' | 'net_savings' | 'liquid_cash';
type CashFlowComparisonRow = {
  key: CashFlowComparisonKey;
  first: number;
  second: number;
  change: Change;
  first_monthly: number;
  second_monthly: number;
  monthly_change: Change;
};
type CashFlowShareRow = {
  key: CashFlowPartKey; // expenses, taxes, fees, net_invested, liquid_cash
  first_share: number | null;
  second_share: number | null;
  share_shift: number | null;
};
type CashFlowComparison = {
  first: ComparisonSide;
  second: ComparisonSide;
  rows: CashFlowComparisonRow[];
  shares: CashFlowShareRow[];
  unconverted: { first: UnconvertedSummary; second: UnconvertedSummary };
};
```

#### Capital

- The capital of a side is that of the last day of its range, of `CapitalReportService.on`.
- **Indicators**: `net_worth`, `liquid_cash`, `investments`, each with its change, and the runway of the net worth and
  of the liquid cash with its change in months (`null` when a side has no runway).
- **By type.** Rows `investments`, `banks`, `cash` before taxes, each with its amounts, its change, its shares of
  the capital before taxes as the composition of `on` gives them, and their shift. The taxes due and the net worth
  are values of their own, without shares.
- **By currency.** One row per currency either side holds, largest first by the amounts of both sides together:
  the trading currency of a stock and the original currency of a balance, before taxes, with the same columns; a
  currency one side lacks is 0 there, with a share of 0.
- **Warnings** of a side are those of its snapshot, with its `unconverted`.

```ts
type CapitalComparisonRow = {
  key: string; // 'investments' | 'banks' | 'cash', or the code of a currency
  name: string;
  first: number;
  second: number;
  change: Change;
  first_share: number | null;
  second_share: number | null;
  share_shift: number | null;
};
type CapitalComparisonValue = { first: number; second: number; change: Change };
type RunwayComparison = { first: Runway | null; second: Runway | null; change_months: number | null };
type CapitalComparison = {
  first: { period: DateRange; as_of: string };
  second: { period: DateRange; as_of: string };
  net_worth: CapitalComparisonValue;
  liquid_cash: CapitalComparisonValue;
  investments: CapitalComparisonValue;
  taxes_due: CapitalComparisonValue;
  runway: { net_worth: RunwayComparison; liquid_cash: RunwayComparison };
  by_type: CapitalComparisonRow[];
  by_currency: CapitalComparisonRow[];
  warnings: { first: PortfolioWarnings; second: PortfolioWarnings };
  unconverted: { first: UnconvertedSummary; second: UnconvertedSummary };
};
```

### `CapitalReportService`

Gains `on(asOf: string, currency: string): CapitalSnapshot`: the capital on a day with its composition and its
runway, for other reports. It answers plain values, checks nothing, and is not reachable over IPC. It reads the
portfolio of the day once, through `PortfolioValuationService.snapshotWithBrokers`. The end of `summary` is the
snapshot of the last day of its period, built by the same code from what `summary` already reads.

```ts
type CapitalSnapshot = PortfolioWarnings & {
  totals: CapitalTotals;
  composition: { by_type: CapitalSlice[]; by_institution: CapitalSlice[]; by_currency: CapitalSlice[] };
  monthly_expenses: number;
  runway: RunwayPair;
  unconverted: UnconvertedSummary;
};
```

### `ExpenseReportService.comparison`

The answer keeps what it has and gains:

- **Indicators**: the mandatory, the regular, and the subscription expenses of each side with their difference
  (`compare`, as the rows of this report).
- **Shares.** Every row gets the share of its category in the total of each side (`shareOf` among the categories
  above zero) and their shift; the totals row is the whole of each side, as the totals row of the summary.
- **Share shift list**: the categories by the amounts of both sides together, largest first, then by name, with the
  rule of the donut (`foldTopN` of 10): with 10 categories or fewer every category is a row and there is no `Other`;
  with more, the 9 largest and one row `Other` that adds up the rest and says how many categories it holds.

```ts
type ComparisonRow = {
  // as today, and:
  first_share: number | null;
  second_share: number | null;
  share_shift: number | null;
};
type ComparisonIndicator = { first: number; second: number; diff: number; diff_percent: number };
type ShareShiftRow = {
  category_id: number | null; // null for Other
  category: string;
  color: string | null;
  /** How many categories the row holds: 1, or those folded into Other. */
  categories: number;
  first: number;
  second: number;
  first_share: number | null;
  second_share: number | null;
  share_shift: number | null;
};
type ComparisonReport = {
  // as today, and:
  indicators: { mandatory: ComparisonIndicator; regular: ComparisonIndicator; subscription: ComparisonIndicator };
  share_shift: ShareShiftRow[];
};
```

### IPC

`methods` of `ipc/contract.ts` gains `comparisonReports`: `cashFlow`, `capital`.

## Data model

None. No migration.

## Module shape

- `electron/services/comparison-reports.ts`: `ComparisonReportService` over `CashFlowReportService`,
  `CapitalReportService`, and `CurrencyService`. It reads no view.
- `electron/services/core/reports.ts`: `change(first, second): Change` and `shareShift(first, second)`, used here and
  by the capital report in place of its own.
- `electron/services/capital-reports.ts`: `on`, with `summary` built on it.
- `electron/services/portfolio-valuation.ts`: `snapshotWithBrokers(asOf, currency)`, what `snapshot` of every broker
  and `byBroker` give for a day, from one read of the investments, the stocks, the rates, and the closes.
- `electron/services/expense-reports.ts`: the indicators, the shares, and the share shift list of `comparison`.
- `electron/services/services.ts`, `electron/services/index.ts`, `electron/ipc/contract.ts`: build the service,
  export its types, list its methods.
- `tests/unit/comparison-reports/`: its suite, through `createServices`; `tests/unit/reports/` gets the additions of
  the expenses comparison; `tests/unit/capital-reports/` gets `on`.
- `tests/unit/reports-crosscheck/comparison.crosscheck.test.ts`: each side of the cash flow against the summary of
  the Cash Flow report of that period, each side of the capital against the summary of the Capital report, and the
  expenses row of the cash flow against the total of the expenses comparison.
- `tests/performance/comparison-reports.large.test.ts`: 10 years of data (30 accounts with a balance every month,
  5,000 investments with daily prices, 20,000 incomes, 50,000 expenses). `cashFlow`, `capital`, and
  `expenseReports.comparison` of two years answer within 200 ms.
- Docs: `docs/reports.md` gets the comparison reports.

## Architecture map

`comparison-reports` joins the group `Reports and years` of `docs/architecture/grand-capital.c4`, with dependencies
on `cash-flow-reports` and `capital-reports`; the pictures are regenerated.

## Boundaries

- `electron/README.md`, report services: `ComparisonReportService` only reads, takes both periods from the caller,
  and never depends on `YearService`.
- One owner of a shared figure: the cash flow is of `CashFlowReportService.totals`, the capital of
  `CapitalReportService.on`, the expenses of `ExpenseReportService`. The comparison works out only differences,
  averages, and shares. `tests/unit/reports-crosscheck` checks that the reports agree.
- `electron/README.md`, IPC: listed methods take and return plain data, so `CapitalReportService.on` is not listed.
- This release is built after the Cash Flow and the Capital report backends.
