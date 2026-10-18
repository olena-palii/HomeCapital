Status: Approved (2026-10-14)

# Design: Expense reports

Status: Approved (2026-10-14)

## Problem

The user needs to see where money goes: per-category totals and shares for a period, monthly averages, comparisons of two periods, and how spending changed year by year, all in one chosen currency. The backend returns data ready for a table or a line chart, so the renderer stays thin; CSV and PNG exports are built by the renderer from the returned data. Reports are computed on every call from stored converted amounts.

## Public interface

### `ExpenseReportService` (`electron/services/expense-reports.ts`)

```ts
constructor(
  view: ReadRepository<ExpenseListRow>,      // expenses_list view: converted amounts
  expenses: ReadRepository<ExpenseDto>,      // expenses table: years and first expense, in any currency
  categories: CategoryService,               // category names
  currencies: CurrencyService,               // defaultCodes()
  now?: () => Date,                          // today = localDate(now())
)
```

- `summary(options: DateRange & { currency }): Result<SummaryReport>`
- `monthlySummary(options: DateRange & { currency }): Result<MonthlySummaryReport>`
- `years(): number[]`
- `history(options: { currency }): Result<HistoryPoint[]>`
- `categoryHistory(options: { currency }): Result<CategoryHistory>`
- `comparison(options: { currency; first: DateRange; second: DateRange }): Result<ComparisonReport>`

All field names are snake_case. Amounts and percentages are not rounded.

### DTOs

```ts
type DateRange = { from: string; to: string }; // inclusive, YYYY-MM-DD; requested ranges and returned periods alike
type MonthlyDateRange = DateRange & { months: number };

type SummaryRow = {
  category_id: number | null; // null on the totals row
  category: string; // 'Total' on the totals row
  total: number;
  total_percent: number;
  mandatory: number;
  mandatory_percent: number;
  non_mandatory: number;
  non_mandatory_percent: number;
  regular: number;
  regular_percent: number;
  non_regular: number;
  non_regular_percent: number;
};
type SummaryReport = { period: DateRange; rows: SummaryRow[]; totals: SummaryRow };
type MonthlySummaryReport = { period: MonthlyDateRange; rows: SummaryRow[]; totals: SummaryRow };

type HistoryPoint = DateRange & {
  year: number;
  total: number;
  mandatory: number;
  non_mandatory: number;
  regular: number;
  non_regular: number;
};

type CategoryHistory = {
  categories: { category_id: number; category: string }[];
  points: (DateRange & { year: number } & { [category_id: string]: number | string })[]; // amount under String(category_id)
};

type ComparisonRow = {
  category_id: number | null;
  category: string;
  first: number;
  second: number;
  diff: number;
  diff_percent: number;
  first_monthly: number;
  second_monthly: number;
  monthly_diff: number;
  monthly_diff_percent: number;
};
type ComparisonSide = DateRange & { monthly: MonthlyDateRange };
type ComparisonReport = { first: ComparisonSide; second: ComparisonSide; rows: ComparisonRow[]; totals: ComparisonRow };
```

### Validation

Every method except `years` validates its options first and returns `{ ok: false, issues }` without reading data:

- `currency` is required (`Currency is required`) and must be a default currency: `Currency <code> is not a default currency` (new `errorNotDefaultCurrency`).
- `from` and `to` are required (`Date from is required`, `Date to is required`), `YYYY-MM-DD` real calendar days, validated by `DateField` (future dates allowed). `from` later than `to` fails on `from` with `Date from cannot be later than date to` (new `errorDateOrder`).
- In `comparison`, date issues are reported as `first.from`, `second.to`, and so on.

### Amounts

- Sums use the converted `amount` in `currency`; expenses without a converted amount are left out.
- `non_mandatory = total - mandatory`, `non_regular = total - regular`.
- Every percentage of a row in `summary` is a share of the period's grand total: `share(x, base) = base === 0 ? 0 : x / base * 100`. In the totals row `total_percent` is 100, `mandatory_percent + non_mandatory_percent = 100`; in a category row `mandatory_percent + non_mandatory_percent = regular_percent + non_regular_percent = total_percent`.
- Any division by 0 (a zero base, 0 months) gives 0.

### Period rules

`today = localDate(now())`; `first` and `last` = the earliest and the latest `date` in the `expenses` table, in any currency, converted or not.

- **Data months** (every report): `dataMonths(first, last, today) = { from: monthStart(first), to: min(monthEnd(last), today) }`. The requested range is narrowed to them with `overlap(range, dataMonths)`. With no expenses at all, or no shared date, the report is empty: no rows, totals of 0, and the period echoes `from`/`to` as requested (`months: 0` for a monthly period). First and last are global, not per range, so a month without expenses between them is a month without spending.
- **Whole months** (monthly values): the range inside the data months is narrowed to the whole calendar months inside it: the start moves to the next 1st unless it is a 1st, the end moves back to the previous month's last day unless it is a last day. If at least one whole month remains, the narrowed range is used and `months` is the count of its months. Otherwise the range inside the data months is kept and `months` is the number of calendar months it touches.

Examples, first expense `2024-06-10`, today `2026-10-14`:

| requested                | last expense | inside data months       | whole months             | months |
| ------------------------ | ------------ | ------------------------ | ------------------------ | ------ |
| `2024-01-01..2024-12-31` | `2026-10-14` | `2024-06-01..2024-12-31` | `2024-06-01..2024-12-31` | 7      |
| `2024-06-15..2024-12-31` | `2026-10-14` | `2024-06-15..2024-12-31` | `2024-07-01..2024-12-31` | 6      |
| `2026-01-01..2026-12-31` | `2026-10-14` | `2026-01-01..2026-10-14` | `2026-01-01..2026-09-30` | 9      |
| `2026-01-01..2026-12-31` | `2026-08-20` | `2026-01-01..2026-08-31` | `2026-01-01..2026-08-31` | 8      |
| `2026-10-01..2026-10-31` | `2026-10-14` | `2026-10-01..2026-10-14` | `2026-10-01..2026-10-14` | 1      |
| `2030-01-01..2030-12-31` | `2026-10-14` | empty                    | empty                    | 0      |

### Methods

- **`summary`** — `period` is the range inside the data months. One row per category with a converted amount in the period, sorted by `total` descending, ties by category name. `totals` covers all rows.
- **`monthlySummary`** — the `summary` of the whole-months range, with every amount divided by `months`; percentages are unchanged by the division. `period` is the whole-months range with `months`.
- **`years`** — distinct years of all expenses (any currency, converted or not), newest first; `[]` when there are none.
- **`history`** — one point per year of `years()`, oldest first. Each year is the range `YYYY-01-01..YYYY-12-31` inside the data months; `from`/`to` are that range. A year whose expenses are all unconverted has amounts of 0.
- **`categoryHistory`** — `categories`: categories with a converted amount in at least one year, sorted by name. `points`: one per year of `years()`, oldest first, with the ranges of `history`, carrying the amount of every listed category under `String(category_id)`, 0 for a year without spending.
- **`comparison`** — each side: `first`/`second` amounts over its range inside the data months, `first_monthly`/`second_monthly` over its whole-months range divided by its `months`. `diff = second - first`, `diff_percent = share(diff, first)`, `monthly_diff = second_monthly - first_monthly`, `monthly_diff_percent = share(monthly_diff, first_monthly)`. Rows: categories with a converted amount in either side, sorted by name; a category missing from one side has 0 there. `totals` covers all rows. Any two ranges are accepted, in any order, including the same range twice.

## Data model

No schema change. Reads the `expenses_list` view and the `expenses` table.

## Module shape

Lives under the existing `expenses` domain; no new domain.

- `electron/db/repository.ts`, `electron/db/drizzle.ts` — `ReadRepository` gains four generic reads, implemented in `DrizzleReadRepository`:
  - `sum<K extends keyof TRow>(options: FilterOptions<TRow> & { column: keyof TRow; groupBy: readonly K[]; yearOf?: keyof TRow }): (Pick<TRow, K> & { year?: number; sum: number | null })[]` — `SELECT <groupBy>, SUM(<column>) ... WHERE <filter> GROUP BY <groupBy>`, also grouped by the year of the `yearOf` date column when given; the WHERE clause comes from `Query.whereFromFilter`; `sum` is `null` when every value of the group is empty. Rows are unordered.
  - `min<K extends keyof TRow>(column: K): TRow[K] | null`, `max<K extends keyof TRow>(column: K): TRow[K] | null` — smallest and largest value, `null` for an empty source.
  - `years(column: keyof TRow): number[]` — distinct years of a `YYYY-MM-DD` text column, ascending.
- `electron/services/core/periods.ts` — date ranges: `DateRange`, `MonthlyDateRange`, `dataMonths(first, last, today)`, `overlap(a, b)`, `wholeMonths(range)`, `rangeIssues(range)`, and `DataPeriods` (data months via `within(range)`, `years()`, and `yearPeriods()` of one dated table, from its `min`/`max`/`years`). Shared by future income and investment reports.
- `electron/services/core/reports.ts` — logic shared by every report: `currencyIssues`, `prefixed`, `share`, `divide`, and `compare(first, second)` giving `diff` and `diff_percent`. Shared by future income and investment reports.
- `electron/services/core/errors.ts` — `errorNotDefaultCurrency`, `errorDateOrder`.
- `electron/services/expense-reports.ts` — `ExpenseReportService`. Each report runs `view.sum` with `filter: { currency }`, a `date` range, and `groupBy: ['category_id', 'mandatory', 'regular']`, then folds the groups in memory; `history` and `categoryHistory` run it once with `yearOf: 'date'` over every expense. Narrowing a year to the data months changes only its `from`/`to`, never its sums, since no expense is dated outside them.
- `electron/services/index.ts` — re-exports `expense-reports`.
- `electron/README.md` — structure lists `periods.ts`, `reports.ts`, and `expense-reports.ts`; the `ReadRepository` boundary lists `sum`, `min`, `max`, `years`.
- Docs: new `docs/reports.md`.

## Boundaries

- README: services never touch SQL. Grouping and summing are generic `ReadRepository` reads; the report logic lives in services: data months and date-range checks in `core/periods.ts`, currency checks, percentages, and differences in `core/reports.ts`, folding and sorting in the report service.
- README: joins live in SQL views. Category names come from `CategoryService`, not from a join in the repository.
- README: one generic `DrizzleReadRepository`, no per-domain subclasses; `sum`, `min`, `max`, `years` are generic over any table or view.
- New rule: report services only read. They never write and never trigger conversion or rate fetches.
- Performance: with 30 years of daily expenses (about 55,000 rows), every report returns in under 200 ms (`tests/performance/`).
