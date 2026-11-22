# Design: Expenses report

Status: Approved (2026-11-22)

## Problem

The first report page: spending of the selected year by category, as a donut and two tables, and the yearly totals of every year as a line chart ([user-interface.md 6.1](user-interface.md#61-reports-expenses)). It is built on the report page pattern (`ReportPage`, `ReportSection`, `useReport`) and adds the report table that the comparison pages will use too.

## Public interface

### `ReportTable` (`src/components/reports/ReportTable.tsx`)

```ts
export type ReportColumn<Row> = {
  key: string;
  header: string;
  /** What the cell shows, already formatted: `formatAmount(row.total)`, `formatPercent(row.total_percent)`. */
  value: (row: Row) => string;
  /** `text-muted` cells, such as the percentages; `text` in the Total row. */
  muted?: boolean;
};

export type ReportTableProps<Row> = {
  /** In order; the first is the text column (Category), the others are amounts or percentages. */
  columns: ReportColumn<Row>[];
  rows: Row[];
  /** The Total row at the bottom. */
  total: Row;
};
```

- A plain `<table>` in a `border` frame with an 8px radius, as wide as the section; columns packed to the left.
- Header row on `surface-muted`, headers in Overline `text-secondary`. Rows separated by `border` lines. Every cell has 12px padding on all sides; headers and values never wrap.
- First column: Body `text`, left aligned; a value longer than the text cut length ends with "..." and shows the whole text in a tooltip (`cutText`, `Tooltip`). Other columns: Numeric, right aligned, at least `10ch` wide; `muted` columns in `text-muted`.
- Total row at the bottom, on `surface-subtle`, bold, every cell in `text`.
- When the columns are wider than the section, the table scrolls horizontally inside its frame; the first column stays at the left edge with the background of its row.
- No hover and no pointer cursor on rows; text can be selected.

### `ReportScope` (`src/pages/reports/useReport.ts`)

```ts
/** The header's year and currency, as a report page gets them from `App`. */
export type ReportScope = { year: number; currency: string; currencySymbol: string };
```

`App` builds it for a report page from the selection; `useSelection` has already switched the year to the report type. The symbol comes from `symbolOf(selection)`, the expression the Expenses data page uses, moved into a function in `App.tsx` next to `Page`.

### `reportYears` (`src/pages/reports/years.ts`)

```ts
/**
 * The ranges a report asks the backend for, from the header's year list.
 * @param year - the selected year.
 * @returns `period`: the period of `year` in the list (narrowed to the data, so the current year ends today), or its
 *   calendar year when the list has no such year; `range`: the first and last year of the list, `year` for both when
 *   the list is empty.
 */
export async function reportYears(year: number): Promise<{ period: YearPeriod; range: YearRange }>;
```

It calls `window.api.years.list()` each time, so every load reads the current list.

### `expenseColumns` (`src/pages/reports/expense-columns.ts`)

`ReportColumn<SummaryRow>[]`: Category; Total, Total %; Mandatory, Mand. %; Non-Mand., Non-M. %; Regular, Reg. %; Non-Reg., Non-R. %. Amounts through `formatAmount`, percentages through `formatPercent` and `muted`. Expense Summary and Expense Monthly use the same columns.

### `ExpensesReportPage` (`src/pages/ExpensesReportPage.tsx`)

```tsx
export function ExpensesReportPage({ scope }: { scope: ReportScope }): JSX.Element;
```

```ts
useReport([scope.year, scope.currency], {
  summary: { load: summary of reportYears(year).period, isEmpty: (s) => s.rows.length === 0 },
  monthly: { load: monthlySummary of reportYears(year).period, isEmpty: (s) => s.rows.length === 0 },
  history: { load: history of reportYears(year).range, isEmpty: (points) => points.every((p) => p.total === 0) },
});
```

`ReportPage` titled "Expenses Report", with `stale` and `refresh` from `useReport`, and four sections in this order:

| Section              | Data      | Content                                                  | Empty text                   |
| -------------------- | --------- | -------------------------------------------------------- | ---------------------------- |
| Expenses by Category | `summary` | `DonutChart` of `slices`, `totals.total` in the center   | No data available for {year} |
| Expense Summary      | `summary` | `ReportTable` of `rows` and `totals`                     | No data available for {year} |
| Expense Monthly      | `monthly` | `ReportTable` of `rows` and `totals` (monthly averages)  | No data available for {year} |
| Expense History      | `history` | `LineChart` of the five lines of 6.1, one point per year | No expense history available |

- Donut and Expense Summary read the same answer, so they always show the same numbers and load together.
- The donut is empty when the summary has no slices, as when refunds net every category to zero or less, while Expense Summary still lists those categories.
- Every answer keeps the symbol of the currency it was asked in, so while a new currency loads, the amounts shown keep their own symbol.
- Every call loads again on a change of the year or the currency and on Refresh; Expense History, which ignores the year, too.
- History lines: Total (`chartSeriesColors.total`), Mandatory and Non-mandatory dashed (`chartSeriesColors.mandatory`), Regular and Non-regular dashed (`chartSeriesColors.regular`), from `HistoryPoint` `total`, `mandatory`, `non_mandatory`, `regular`, `non_regular`; X labels are the years.
- No export buttons: Report export adds `exportAs` and `onExport` to these sections.

## Data model

No change.

## Module shape

- `src/components/reports/ReportTable.tsx`, exported with `ReportColumn` from `index.ts`.
- `src/pages/ExpensesReportPage.tsx`; `src/pages/reports/years.ts`, `src/pages/reports/expense-columns.ts`; `ReportScope` in `src/pages/reports/useReport.ts`.
- `src/App.tsx`: `reports/expenses` with a report year and a currency opens `ExpensesReportPage`; `symbolOf(selection)` shared with the Expenses data page.
- Gallery, Reports page, new section "Report table": "Expense Summary" (6 categories, 11 columns), "Long category names", "Narrow, 400px" (scrolls, Category stays).
- [user-interface.md](user-interface.md):
  - 4.7 **Report tables**: the frame, header background, lines, widths, alignment, the cut Category text, the horizontal scroll with the first column staying, no hover.
  - 8 Roadmap: Expenses report checked.

## Boundaries

- [src/README.md](../../src/README.md): `ReportTable` knows nothing of the app and gets formatted values in props; `expenseColumns`, which knows the backend `SummaryRow`, lives in `pages/reports`. `reportYears` reaches `window.api`, so it lives in `pages/`.
- Values only through `format/formatters.ts`; colors only through role classes and `styles/chart-colors.ts`; text styles only through `font-*`.
- `ReportTable` is in the gallery in the same commit.
