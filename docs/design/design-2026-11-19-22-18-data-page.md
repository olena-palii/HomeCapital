# Design: Data page

Status: Approved (2026-11-19)

## Problem

The table, toolbar, filter panel, and pagination of Release 2 work only in the gallery, on data kept in memory. Every Data tab page shares the same behavior on top of them ([user-interface.md 4.1](user-interface.md#41-data-page)), driven by the backend's `list`. This item builds that behavior once and opens the first real page with it: Categories, with its columns, default sort, and filters ([5.2](user-interface.md#52-categories)). Dialogs, CSV export, and CSV import come in the next items of Release 3, each with its Categories part.

The interface names the third category type Commissions, while the backend stores `fees`. The type is renamed first, in a commit of its own, so the raw value the page shows, searches, imports, and exports is `commissions`.

## Public interface

### Category type (backend, first commit)

```ts
// electron/db/schema/enums.ts
export const transactionTypes = ['expenses', 'taxes', 'commissions'] as const;
```

- `categories.create` / `update` / `import` accept `commissions`; `fees` is an error like any unknown type. Import accepts `commission` and `commissions` in any case, like the other types.
- Migration `0006_category_type_commissions.sql`: `UPDATE categories SET type = 'commissions' WHERE type = 'fees';`. The column is plain `text`, so the schema does not change.
- The seed `electron/db/seed/categories.csv` has `Commissions,commissions,...`.

### `useDataPage` (`src/pages/data/`)

The state of one data page, loaded through the page's `list`. Every option the backend's `list` takes is built here; pages do not build requests.

```ts
export type ListPage<TRow> = { items: TRow[]; total: number };

export type DataPageConfig<TRow extends { id: number }, TFilter extends object> = {
  /** Page title and accessible name of the table, for example "Categories". */
  title: string;
  /** The backend's list, for example `window.api.categories.list`. */
  list: (
    options: TFilter & { search?: string; sortBy?: string; sortOrder?: 'asc' | 'desc'; page: number; size: number },
  ) => Promise<ListPage<TRow>>;
  columns: Column<TRow>[];
  /** The sort the page opens with; its arrow is shown. Unsorted sends no `sortBy`, so the backend's default order applies. */
  defaultSort?: Sort;
  /** The filters of the panel; without them, no Filters button. */
  filters?: {
    defaults: TFilter;
    /** The groups of the panel for the current value. */
    render: (value: TFilter, onChange: (value: TFilter) => void) => ReactNode;
  };
};

export function useDataPage<TRow extends { id: number }, TFilter extends object>(
  config: DataPageConfig<TRow, TFilter>,
): DataPageState<TRow, TFilter>;
```

`DataPageState` holds the rows, the total, `loading`, `error`, and the controlled values with their setters, in the shape `DataTable`, `DataToolbar`, and `Pagination` take.

Behavior:

- **Request.** `list({ ...filters, search, sortBy, sortOrder, page, size })` on opening and after every change of any of them. `size` starts at 10.
- **Latest answer only.** A response to an older request is dropped, so a quick search never shows rows of a previous text.
- **Page 1.** A change of the search, a filter, or rows per page returns to page 1. A sort change keeps the page.
- **Selection.** Kept across pages and rows per page; cleared by a change of the search or a filter.
- **Sort.** Starts as `defaultSort`. The cycle ascending, descending, unsorted comes from `DataTable`; unsorted sends no `sortBy`. Hiding the sorted column keeps the sort.
- **Filters changed.** `changed` is true while the filters differ from `defaults`; Reset sets `defaults`.
- **Load error.** A rejected `list` gives no rows, a total of 0, a cleared selection, and `error: true`. The next change of the search, a filter, the sort, or the page tries again. The main process already logs the error ([handlers.ts](../../electron/ipc/handlers.ts)).
- **Year.** Not read: Categories does not depend on the year. A year-dependent page adds it in Release 4.
- **Reset on leaving.** All state lives in the page component. `App` renders the open page with `key={page}`, so leaving it unmounts it and every value starts from its default on return.

### `DataPage` (`src/pages/data/`)

```tsx
export function DataPage<TRow extends { id: number }, TFilter extends object>(props: {
  config: DataPageConfig<TRow, TFilter>;
}): JSX.Element;
```

Title (Title style), `DataToolbar` (search, Columns, filters, selection bar with the count and Clear selection only), `DataTable` (`onEdit` does nothing yet), and `Pagination`. No header buttons yet: Add, Import CSV, Export CSV, Update, and Delete come with their items.

### `CategoriesPage` (`src/pages/`)

```ts
const categoriesPage: DataPageConfig<CategoryDto, CategoryFilter> = {
  title: 'Categories',
  list: window.api.categories.list,
  columns: [
    { id: 'color', header: 'Color', kind: 'color' },
    { id: 'name', header: 'Name', kind: 'text', sortable: true },
    { id: 'mandatory', header: 'Mandatory', kind: 'flag', sortable: true },
    { id: 'regular', header: 'Regular', kind: 'flag', sortable: true },
    { id: 'type', header: 'Type', kind: 'badge', sortable: true, value: (row) => typeLabels[row.type] },
  ],
  defaultSort: { column: 'name', order: 'asc' },
  filters: { defaults: { mandatory: 'all', regular: 'all', type: [] }, render: ... },
};
// typeLabels = { expenses: 'Expenses', taxes: 'Taxes', commissions: 'Commissions' }
```

- Filters: Mandatory and Regular as single-choice `ToggleGroup` All / Yes / No; Type as multiple-choice `ToggleGroup` Expenses / Taxes / Commissions, none selected showing all.
- Search goes to the backend, which looks at Name and Type; Color is not searched.
- `App` shows `CategoriesPage` for `data/categories`; other pages keep the placeholder.

### `DataTable` and `EmptyState` (changed)

- `DataTable` gets `error?: boolean`: the area of the rows shows the empty state with a `danger` `CircleAlert` and "Could not load the records" in place of "No data found"; the header checkbox is disabled as with no rows.
- `EmptyState` gets `icon?: LucideIcon` and `tone?: 'muted' | 'danger'`; the default stays the `text-faint` `Inbox`. `danger` colors the icon and the text.

### `user-interface.md` (changed)

- Roadmap, Release 3: the item "Categories page" goes; its parts move into the items that need them. A first item renames the type to Commissions. Update and Delete move from "Data page" to the dialogs item, and so does the refresh of the year list: after a write, only on pages that depend on the year.
- 1.4: the pill badge is for a category name on other pages and for a category type.
- 4.1 Sorting: hiding a sorted column with the Columns dropdown keeps the sort; its arrow shows again with the column.
- 4.1: a new Load Error part, as described under `useDataPage`.
- 5.2: Type is shown as Expenses, Taxes, or Commissions; search looks at Name and Type.

## Data model

No new table or column. Migration `0006_category_type_commissions.sql` rewrites `fees` to `commissions` in `categories.type`.

## Module shape

- `electron/db/schema/enums.ts`, `electron/db/migrations/0006_category_type_commissions.sql`, `electron/db/seed/categories.csv`: the type rename.
- `src/pages/data/useDataPage.ts`, `src/pages/data/DataPage.tsx`: the shared data page. New folder `src/pages/data/`.
- `src/pages/CategoriesPage.tsx`: the Categories config and component.
- `src/components/base/EmptyState.tsx`, `src/components/data/DataTable.tsx`: the error state; both in the gallery.
- `src/App.tsx`: renders the open page with `key={page}`.
- `src/README.md`: `pages/data/` in the structure.

## Boundaries

- [src/README.md](../../src/README.md): `pages/` know the app and call `window.api`; `components/` stay props-only, so the error text and icon are a `DataTable` prop, not an API call. Every new state of a component is in the gallery in the same commit.
- [electron/README.md](../../electron/README.md): a schema or import change that breaks a seed file updates it in the same commit; `npm run test:seed` checks it.
- Only types are imported from `@services` (`CategoryDto`, the filter DTO); requests go through `window.api`.
- Tests: page behavior in `tests/component/pages/` through `CategoriesPage` with `installFakeApi` stubbing `categories.list`; the rename in the category service tests.
