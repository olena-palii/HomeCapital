Status: Approved (2026-12-02)

# Design — Incomes Report Backend

## Problem

The Incomes report shows what was earned in a year: by category, active against passive, the taxes expected from
it, month by month, and across years. This release adds only the backend that answers it, on top of the shared
report foundation, so the page and the later reports (Cash Flow, Capital) read one Gross Income.

## Public interface

`IncomeReportService` (new, in `electron/services/income-reports.ts`), built by `createServices` as `incomeReports`.
Every method takes a default currency and its periods from the caller, only reads, and answers a `Result` with the
issues of its options, as `ExpenseReportService` does.

### What an income is here

- The report counts the incomes and the dividends together. A dividend has no income category: all dividends are
  one row, `source: 'dividends'`, `category_id: null`, named `Dividends`, without a color.
- **Gross** of a record is its whole amount: its converted amount plus the External charges linked to it. A
  reversal or a refund, an amount below zero, lowers the sums and takes no share.
- **Passive** is every dividend and every income with `passive` set; **active** is every other income. The flag is
  of the record, so one category can have both.
- **Expected tax** of a record:
  - its category has a tax rate above 0 for the year of its date (`IncomeCategoryService.taxRates`): `gross * rate /
100`;
  - otherwise, and for every dividend: the taxes actually withheld from it, the taxes linked to the record, returns
    with their sign. A commission is never a tax.
- **Net income** is `gross - expected tax`, so the two always add up to the gross.
- The External charges and the linked taxes of the records come from one read, `FeeService.linkedCharges`, of the
  foundation: an External tax is in both, and a fee without a rate is counted once.
- A record or a fee without a rate into the report currency counts as 0 and is counted in `unconverted`.

### Methods

- `summary(options: ReportPeriodOptions): Result<IncomeSummaryReport>`: the rows of the period, largest gross first,
  then by name; a row with nothing in the period is left out. With them the totals, the donut slices (the largest 9
  and `Other` when there are more than 10, by `foldTopN`), the structure, the year-over-year of the total by
  `yoyWithRunRate`, the average per whole month, and the rate quality.
- `monthlySummary(options): Result<IncomeMonthlySummaryReport>`: the rows and the totals of the whole months of the
  period, each amount and count divided by the number of those months.
- `monthlyTimeline(options): Result<IncomeTimelineReport>`: always 12 months, each with its total, active, passive,
  expected tax, net income, and count, and whether it is partial or still to come; the average of the whole months,
  the month of the highest total, and the 12 monthly totals of every row.
- `currencyMix(options): Result<IncomeCurrencyMixReport>`: the gross per original currency of the records, largest
  first, with its share and count, and the rate quality.
- `topIncomes(options: TopIncomesOptions): Result<TopIncomeRow[]>`: the records with the largest gross, then the
  latest, then by id; `limit` is 5 by default, from 1 to 50. It serves the largest incomes of the year, of one row
  (`category_id`, or `source: 'dividends'`), and the largest passive ones (`passive: true`).
- `history(options: IncomeHistoryOptions): Result<IncomeHistoryPoint[]>`: one point per year of a range, oldest
  first, with the change against the year before and, for a partial year, its run-rate. The expected tax of a year
  uses the rates of that year.
- `categoryHistory(options: IncomeHistoryOptions): Result<IncomeCategoryHistory>`: the gross of every row per year
  with its growth, and the same for all passive income together.
- `totals(period: DateRange, currency: string): IncomeTotals`: the figures other reports reuse. It answers plain
  values, checks nothing, and is not reachable over IPC.

```ts
type IncomeRowKey = { source: 'incomes' | 'dividends'; category_id: number | null };
type IncomeAmounts = {
  total: number; // gross
  active: number;
  passive: number;
  expected_tax: number;
  net_income: number;
  count: number; // converted records
};
type IncomeSummaryRow = IncomeRowKey &
  IncomeAmounts & {
    category: string;
    color: string | null;
    total_percent: number | null; // among the rows above zero
    tax_rate: number | null; // of the year of `period.from`; null without a rate above 0
  };
type IncomeStructure = {
  active: number;
  passive: number;
  passive_percent: number | null;
  dividends: number;
  passive_incomes: number; // passive without the dividends
  passive_count: number;
  passive_monthly_average: number; // over the whole months
  passive_annualized: number | null; // for a partial year
};
type IncomeSummaryReport = ReportPeriodMeta &
  YoyMetrics & {
    rows: IncomeSummaryRow[];
    totals: IncomeAmounts & { expected_tax_percent: number | null };
    slices: IncomeSlice[]; // IncomeRowKey, category, color, total, total_percent
    other_categories: IncomeSlice[];
    structure: IncomeStructure;
    monthly_average: number;
    unconverted: UnconvertedSummary;
    rate_matches: RateMatchCounts;
  };
type IncomeMonthlySummaryReport = { period: MonthlyDateRange; rows: IncomeSummaryRow[]; totals: IncomeAmounts };
type IncomeMonthlyPoint = IncomeAmounts & { month: number; partial: boolean; future: boolean };
type IncomeTimelineReport = ReportPeriodMeta & {
  average: number;
  peak_month: number | null;
  points: IncomeMonthlyPoint[];
  by_row: (IncomeRowKey & { months: number[] })[];
};
type IncomeCurrencyMixReport = {
  period: DateRange;
  rows: { currency: string; amount: number; percent: number | null; count: number }[];
  rate_matches: RateMatchCounts;
};
type TopIncomesOptions = ReportPeriodOptions & {
  source?: 'incomes' | 'dividends';
  category_id?: number;
  passive?: boolean;
  limit?: number;
};
type TopIncomeRow = IncomeRowKey & {
  id: number;
  date: string;
  description: string | null;
  category: string;
  color: string | null;
  stock: string | null; // the ticker of a dividend
  passive: boolean;
  original_amount: number; // as recorded
  original_currency: string;
  amount: number; // gross
};
type IncomeHistoryOptions = YearRange & { currency: string; current_period?: DateRange };
type IncomeHistoryPoint = IncomeAmounts & {
  year: number;
  yoy_percent: number | null;
  partial: boolean;
  annualized: number | null;
};
type IncomeCategoryHistory = {
  rows: (IncomeRowKey & { category: string; color: string | null; total: number; growth_percent: number | null })[];
  points: { year: number; totals: number[] }[]; // one total per row, in the order of `rows`
  passive: { total: number; growth_percent: number | null; points: { year: number; amount: number }[] };
};
type IncomeTotals = {
  gross: number;
  incomes: number;
  dividends: number;
  active: number;
  passive: number;
  expected_tax: number;
  passive_expected_tax: number;
  unconverted: UnconvertedSummary;
};
```

Issues: `currency` that is not a default one, a date that is not a day, `from` after `to`, a range of years out of
order, each under its field, with the messages of the expense reports (`periodReportIssues`, `historyIssues`).

### IPC

`methods` of `ipc/contract.ts` gains `incomeReports`: `summary`, `monthlySummary`, `monthlyTimeline`, `currencyMix`,
`topIncomes`, `history`, `categoryHistory`.

## Data model

None. No migration.

## Module shape

No new domain: a second report service next to `expense-reports.ts`.

- `electron/services/income-reports.ts`: `IncomeReportService` over the incomes view, the dividends view,
  `IncomeCategoryService`, `StockService`, `CurrencyService`, and `FeeService`.
- `electron/services/services.ts`, `electron/services/index.ts`, `electron/ipc/contract.ts`: build it, export its
  types, list its methods.
- `tests/unit/income-reports/`: its suites, through `createServices`.
- `tests/unit/reports-crosscheck/`: new suites that give one set of data to several reports and check that the same
  figure of the same period is equal in each. This release starts it: the gross and the expected taxes of the
  categories with a rate against `TaxesDueService`.
- `tests/performance/income-reports.large.test.ts`: 10 years of data (20,000 incomes, 5,000 dividends, 5,000
  External fees and linked taxes). Every method of a year, and `history` and `categoryHistory` of all the years,
  answer within 200 ms.
- Docs: `docs/reports.md` gets the income reports.

## Architecture map

`income-reports` joins the group `Reports and years` of `docs/architecture/grand-capital.c4`, with a types-only
dependency on the group of `FeeService`; the pictures are regenerated.

## Boundaries

- `electron/README.md`, report services: it only reads, never converts or fetches, takes every period from the
  caller, and never depends on `YearService`. Sums go through `ReadRepository.sum` where the whole amount is not
  needed; the External charges and the linked taxes come only from `FeeService`, the only reader of the link of a
  fee to its record.
- Shared report logic comes from `core/periods.ts` and `core/reports.ts`: whole months, the run-rate and
  year-over-year, folding, the rate quality, and the option checks. The report service only groups by its own
  properties (category, source, passive) and sorts.
- `electron/README.md`, IPC: listed methods take and return plain data, so `totals`, which other services call, is not
  listed.
- New rule, written into `electron/README.md`: a figure several reports show has one owner. A report service gives
  it to the others through a plain `totals` method, and `tests/unit/reports-crosscheck` checks that the reports
  agree.
