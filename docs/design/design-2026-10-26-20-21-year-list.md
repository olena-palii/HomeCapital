Status: Approved (2026-10-26)

# Design: Year list and report periods

Status: Approved (2026-10-26)

## Problem

Every page of the interface picks a year from one shared list ([user-interface.md 3.4](user-interface.md#34-year-filter)), but the backend only lists the years that have expenses, and the renderer cannot reach it. Expense reports also narrow periods to the months between the first and the last expense, so a year with months without records is averaged over fewer months than it really had; past years must count as whole years, and only the first year of data and the current year are partial.

## Public interface

### `YearService` (`electron/services/years.ts`)

```ts
/** One year of the year list and its part inside the data range. */
export type YearPeriod = DateRange & { year: number };

export class YearService {
  /**
   * @param tables - date columns of every convertible table (only expenses for now).
   * @param now - today = `localDate(now())`.
   */
  constructor(tables: DatedTable[], now: () => Date = () => new Date());

  /** Every year from the earliest to the latest record date across the tables, gaps included, oldest first, each with its period; `[]` when there are no records. */
  list(): YearPeriod[];
}
```

- The years run from the year of the earliest record to the year of the latest one. Records are never dated in the future, so the latest year is at most the current one. The list does not extend to the current year: expenses in 2021-2022 and incomes in 2025 give 2021 to 2025, also in 2026.
- Each year's period is its calendar year narrowed to the data range: from the 1st of the month of the earliest record across the tables to today. It does not depend on the latest record: a past year without records after August still ends on December 31.
- With no records, the renderer falls back to the current year; the backend does not invent one.
- Exposed over IPC: `years: ['list']`.

Example: today `2026-10-26`, earliest record an income on `2021-03-10`, expenses from `2021-06-02`, no records after `2024-08-15` until 2026:

| year | from         | to           | months averaged (`wholeMonths`) |
| ---- | ------------ | ------------ | ------------------------------- |
| 2021 | `2021-03-01` | `2021-12-31` | 10                              |
| 2023 | `2023-01-01` | `2023-12-31` | 12                              |
| 2024 | `2024-01-01` | `2024-12-31` | 12                              |
| 2026 | `2026-01-01` | `2026-10-26` | 9 (to `2026-09-30`)             |

With today `2026-01-15`, 2026 is `2026-01-01..2026-01-15`, averaged over 1 month.

### `ExpenseReportService` (`electron/services/expense-reports.ts`)

Reports do not know the year list or the data range: the renderer sends the periods of the years it shows, taken from `years:list`. `years()` is removed.

```ts
constructor(view: ReadRepository<ExpenseListRow>, categories: CategoryService, currencies: CurrencyService);

export type HistoryOptions = YearRange & { currency: string };   // YearRange = { from: number; to: number }, in core/periods.ts
```

- `summary`, `monthlySummary`, `comparison`: signatures do not change. They cover the requested range as is and return it as their period; there is no narrowing to data.
- Averages (`monthlySummary`, monthly amounts of `comparison`) use `wholeMonths` of the requested range (unchanged), so a current year sent as `2026-01-01..2026-10-26` is averaged over January to September.
- `history` and `categoryHistory` take a first and a last year, usually those of the year list. They return one point per year from the first to the last, oldest first, each a whole calendar year: the amounts are those of all its expenses (one query grouped by year), 0 for a year without converted expenses. Points no longer carry `from`/`to`: `HistoryPoint = { year, total, mandatory, non_mandatory, regular, non_regular }`, `CategoryHistoryPoint = { year } & { [category_id]: number }`.
- Year range checks (`yearRangeIssues` in `core/periods.ts`): both years required integers (`Year from is required`, `Invalid year to: 2025.5. Expected format: YYYY`), `from` not later than `to` (`Year from cannot be later than year to`).
- A range without expenses returns amounts of 0 and, for averages, the months of the range.

### IPC (`electron/ipc/contract.ts`)

```ts
export const methods = {
  // ...
  years: ['list'],
  expenseReports: ['summary', 'monthlySummary', 'history', 'comparison'],
} as const satisfies ...;
```

`categoryHistory` stays off IPC until a page needs it.

## Data model

No change.

## Module shape

- `electron/services/years.ts`: `YearService`, `YearPeriod`. New service, not a new table domain.
- `electron/services/core/periods.ts`: keeps `overlap`, `wholeMonths`, `monthsTouched`, `rangeIssues`, and the types; `dataMonths` and `DataPeriods` are removed.
- `electron/services/services.ts`: builds `YearService` from the expenses repository and `now`, returns it as `years`. `ExpenseReportService` no longer gets the expenses repository or `now`.

## Boundaries

- [electron/README.md](../../electron/README.md): `YearService` only reads, through `ReadRepository.min`/`max`; services never touch SQL. It is built only by `createServices`.
- New rule: every convertible table is passed to `YearService` in `createServices`. A new convertible domain (incomes, balances, ...) adds its table there, and so joins the year list and its periods.
- Report services never depend on `YearService`: they take the periods to report on from the caller.
- Docs: new `docs/years.md` (Year list with the periods and the example table); `docs/reports.md` drops "Expense years" and "data months", and history takes a first and a last year; the roadmap item in [user-interface.md](user-interface.md) becomes "Year list and report periods".
