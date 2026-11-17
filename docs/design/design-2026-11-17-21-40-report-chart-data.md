# Design: Report data for charts

Status: Approved (2026-11-17)

## Problem

The expense report and comparison pages draw categories in their own colors, show a donut of the top categories with "Other", list the comparison by the size of the change, and show a change from zero as +100% ([user-interface.md 6.1](user-interface.md#61-reports-expenses), [6.2](user-interface.md#62-comparison-expenses)). Report rows carry no color, the comparison is sorted by name, a change from zero is 0%, and there are no donut slices.

## Public interface

### Rows (`electron/services/expense-reports.ts`)

```ts
type SummaryRow = { category_id: number | null; category: string; color: string | null; total: number; ... };
type ComparisonRow = { category_id: number | null; category: string; color: string | null; first: number; ... };
```

- `color` is the category's color; `null` in the Total row. `summary`, `monthlySummary`, and `comparison` rows all carry it.

### Comparison order

- Rows are sorted by the absolute difference `|diff|`, largest first, then by category name. The first 10 rows are the Top 10 Categories chart.

### Change from zero (`electron/services/core/reports.ts`)

```ts
compare(0, 50); // { diff: 50, diff_percent: 100 }
compare(0, 0); // { diff: 0, diff_percent: 0 }
compare(40, 50); // { diff: 10, diff_percent: 25 }
```

- A first value of 0 and a second value that is not 0 give `diff_percent: 100`; both 0 give 0. It applies to `diff_percent` and `monthly_diff_percent`, rows and totals.

### Donut slices

```ts
type DonutSlice = {
  category_id: number | null;
  category: string;
  color: string | null;
  total: number;
  total_percent: number;
};
type SummaryReport = { period: DateRange; rows: SummaryRow[]; totals: SummaryRow; slices: DonutSlice[] };
```

- Only `summary` returns slices; `monthlySummary` does not.
- Slices are the categories with a total above 0, in row order (largest first).
- Up to 10 such categories: one slice each. More than 10: the first 9, then `Other` (`category_id: null`, `category: 'Other'`, `color: null`) with the sum of the rest and its percentage of the period's total.
- No spending: `slices: []`.

```ts
// 11 categories with spending
summary.slices.map((s) => s.category); // [9 largest..., 'Other']
```

## Data model

No changes.

## Module shape

- `electron/services/expense-reports.ts`: `color` in rows, comparison sort, `slices`.
- `electron/services/core/reports.ts`: `compare`.

No new domain. The IPC contract is unchanged.

## Boundaries

- [electron/README.md](../../electron/README.md): report services only read; the color comes from `CategoryService.labelsBy('color')`, as the name comes from `labelsBy('name')`; shared report logic (`compare`) stays in `services/core/reports.ts`.
- Docs: [docs/reports.md](../reports.md) (the color of each row, the comparison order, a change from zero is 100%, the donut slices of the expense summary); the roadmap item in [user-interface.md](user-interface.md) is checked.
