# Design: Table components

Status: Approved (2026-11-19)

## Problem

Every data page of Release 3 and later shows its records in the same table with sort headers, row selection, an edit column, an empty state, loading, and pagination ([user-interface.md 4.1](user-interface.md#41-data-page): Table Layout to Pagination). None of it exists yet, so it is built once as components that pages fill with their columns and backend results.

## Public interface

Two controlled components in `src/components/data/`. They hold no state of their own: the page keeps the sort, the selection, the page, and the rows, so it can clear the selection or return to page 1 when the search, a filter, or the year changes.

### `DataTable`

```ts
export type ColumnKind = 'date' | 'amount' | 'text' | 'longText' | 'badge' | 'flag' | 'color';
export type CellValue = string | number | boolean | null | undefined;

export type Column<TRow> = {
  /** Unique; the sort column and the hidden list name it; by default also the field of the row it shows. */
  id: string;
  /** Header text, shown in Overline style. */
  header: string;
  kind: ColumnKind;
  /** The value of the cell when it is not `row[id]`, for example a category name looked up by id. */
  value?: (row: TRow) => CellValue;
  sortable?: boolean;
};

export type Sort = { column: string; order: 'asc' | 'desc' };

/**
 * The selected records of every page: the ids picked one by one, or every matching record but the ids unticked.
 * The same as the backend's `TableSelection`: `ids` is its id list, `except` its `excludeIds`.
 */
export type Selection = { all: false; ids: number[] } | { all: true; except: number[] };

export type DataTableProps<TRow extends { id: number }> = {
  /** Accessible name of the table, for example "Expenses". */
  label: string;
  columns: Column<TRow>[];
  /** The rows of the current page, already sorted and cut by the backend. */
  rows: TRow[];
  sort?: Sort;
  /** The next sort of the cycle ascending, descending, unsorted; `undefined` is unsorted. */
  onSortChange: (sort: Sort | undefined) => void;
  /** Number of matching records on every page. */
  total: number;
  selection: Selection;
  onSelectionChange: (selection: Selection) => void;
  /** Ids of the columns not shown. */
  hidden?: string[];
  onEdit: (row: TRow) => void;
  /** True while new rows load; the page keeps passing the previous rows until they arrive. */
  loading?: boolean;
};

export function DataTable<TRow extends { id: number }>(props: DataTableProps<TRow>): JSX.Element;
```

Cells by kind, each value through `src/format/formatters.ts` ([1.4](user-interface.md#14-value-formats)). A `null` or `undefined` value gives an empty cell (an unconverted amount).

| Kind       | Cell                                                                                                | Min width                        |
| ---------- | --------------------------------------------------------------------------------------------------- | -------------------------------- |
| `date`     | `formatDate`, Numeric                                                                               | none                             |
| `amount`   | `formatAmount`, Numeric, right-aligned (header too)                                                 | `10ch` of Numeric (`100,000.00`) |
| `text`     | Body; longer than 30 characters cut with "..." and the full text in a tooltip                       | none                             |
| `longText` | as `text`                                                                                           | 240px                            |
| `badge`    | category pill (`surface-subtle`, `text`), cut as `text`                                             | 160px                            |
| `flag`     | `success` `Check` for true, `border-strong` `X` for false, centered, with `aria-label` "Yes" / "No" | none                             |
| `color`    | swatch with the hex code in a tooltip                                                               | none                             |

Layout and behavior:

- `<table aria-label={label}>` fills the width inside a Large-radius `border` frame that scrolls horizontally when it is wider. Cells have 12px vertical and 16px horizontal padding, never wrap, and shrink to the wider of the header and the values (`w-px`); a filler column before the edit column takes the rest.
- Columns: checkbox, the shown columns in order (`hidden` left out), filler, edit. Header row `surface-muted`, Overline `text-secondary`.
- **Sort header** (`sortable`): the whole header text is a `<button>` (focus ring, `text` on hover); the `<th>` has `aria-sort` `ascending` / `descending` when sorted. A click calls `onSortChange` with the next step of ascending, descending, unsorted, starting from ascending for a column that is not sorted. `ChevronUp` / `ChevronDown` (16px) after the text, before it in an `amount` column; no arrow when unsorted. Checkbox, filler, and edit columns never sort.
- **Selection** ([Row Selection](user-interface.md#row-selection)):
  - A row is ticked when `ids` has its id, or, with `all`, when `except` does not.
  - The header checkbox ("Select all rows") is checked for `{ all: true, except: [] }`, empty for `{ all: false, ids: [] }`, and partly selected otherwise. Empty or partly selected, a click gives `{ all: true, except: [] }`; checked, `{ all: false, ids: [] }`. Disabled with no rows.
  - Ticking a row adds its id to `ids`, or removes it from `except`; unticking does the opposite. When `ids` reaches `total` the selection becomes `{ all: true, except: [] }`, and when `except` does, `{ all: false, ids: [] }`.
  - Row checkboxes are "Select row".
- **Rows**: `border` lines between them, `surface-muted` on hover, `group` for the row icon button, the text cursor; their text can be selected. Double-click unselects the word it selected and calls `onEdit(row)`, except on the checkbox or the Edit button; a single click does nothing. The last cell holds `RowIconButton` `SquarePen` "Edit" that calls `onEdit(row)`.
- Every cell is one 24px line, so every row is 48px high. With fewer than 5 rows, blank rows of the same height fill up to 5; a line over the first one closes the last row, the others have none. With no rows, `EmptyState` "No data found" is centered over that area.
- Both checkboxes sit in a block, so the header row keeps its height whatever the header checkbox shows.
- **Loading**: `useLoadingIndicator(loading)` (300 ms, at least 400 ms). While it shows, a `Spinner` is centered over the area of the rows, the rows are at 50% opacity and do not react to the pointer; with no rows the spinner replaces the empty state.

### `Pagination`

```ts
export type PaginationProps = {
  /** 1-based. */
  page: number;
  pageSize: number;
  /** Number of matching records. */
  total: number;
  onPageChange: (page: number) => void;
  onPageSizeChange: (pageSize: number) => void;
};

export function Pagination(props: PaginationProps): JSX.Element;
```

- Page count is `ceil(total / pageSize)`; 0 with no records.
- Left: "Showing A-B of N" (`formatNumber(n, 0)` for each number, Numeric), "Showing 0 of 0" with no records.
- Right: "Rows per page" and a `Select` with 5, 10, 20, 50, 100 (`aria-label` "Rows per page"); First, Previous, "page / count" (Numeric), Next, Last. First and Previous are disabled on page 1, Next and Last on the last page, all four with no records ("0 / 0").
- Texts in Body `text-muted`. The buttons call `onPageChange` with 1, `page - 1`, `page + 1`, the count.

### Changes in `src/components/base/`

- `BorderedIconButton` (in `IconButton.tsx`, same props as `IconButton`): a 34px square with a `border-strong` border and Medium radius, a 16px `text` icon, `surface-muted` on hover, a tooltip and `aria-label` from `label`, dimmed when disabled. Used for the pagination buttons.
- `Checkbox`: `label` becomes optional, with an `aria-label` prop for a checkbox without a visible label (the table checkboxes).
- `src/format/formatters.ts`: `cutText(text: string): string` cuts to `formatConfigs.cutLength` (30) characters and adds "..."; shorter text is returned as is.

## Data model

No change.

## Module shape

- `src/components/data/DataTable.tsx`: `DataTable`; column kinds, cells, and widths in `src/components/data/table-cells.tsx`.
- `src/components/data/Pagination.tsx`: `Pagination`.
- `src/components/data/index.ts` exports both and their types.
- New dependency `@tanstack/react-table` 9.3.1. `DataTable` uses `useTable` with `tableFeatures({ rowSortingFeature, columnVisibilityFeature })`, no client row models, `manualSorting: true`, `getRowId: (row) => String(row.id)`, `sortDescFirst: false`; its sort and visibility state are mapped from and to the props. TanStack does not hold the selection, as it sees only the rows of one page; `DataTable` works it out from `selection` and `total`.
- Gallery: section "Data table" on the Data tab (`src/gallery/TableExamples.tsx`):
  - a working table of 23 sample expenses with every kind (a long category name, a description over 30 characters, an empty amount), sorted, selected, and paged in memory by the gallery, with "N selected" and "Edit: date amount" for the last Edit or double-click;
  - tables with 0, 1, and 5 rows;
  - loading before the first rows and over rows, with the spinner always on;
  - every column in a 480px frame, scrolling horizontally;
  - a small table of names and colors.

## Boundaries

- [src/README.md](../../src/README.md): `components/` know nothing of the app; `components/data` is built from `components/base`, and Radix stays in `base`. TanStack Table is imported only in `components/data`; this rule is added to the README.
- Values only through `format/formatters.ts`: the cells and the pagination texts use it, including the new `cutText`.
- Every new component and state is in the gallery in the same commit.
