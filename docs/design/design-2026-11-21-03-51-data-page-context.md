# Design: Data page context

Status: Approved (2026-11-21)

## Problem

The shared data page of Release 3 serves Categories, which depends on nothing outside its own table. Expenses and the other converted pages also depend on the year and currency of the header, show a total, choose values from lists loaded from other tables, and have form fields that change each other ([user-interface.md 4.1](user-interface.md#41-data-page), [3.4](user-interface.md#34-year-filter)). This item gives `DataPage` and `useDataPage` what those pages need, without changing Categories.

## Public interface

### `DataScope` and the props of `DataPage` (`src/pages/data/`)

```ts
/** The header's year and currency, for a page that depends on the year. */
export type DataScope = { year: number | 'all'; currency: string };

export type DataPageProps<...> = {
  config: DataPageConfig<...>;
  /** Left out by a page that does not depend on the year (Categories). */
  scope?: DataScope;
  /** Called by a click on the warning of the total block. */
  onOpenCurrencies?: () => void;
  /** Called after every write (add, edit, bulk update, delete, import) of a page with a `scope`. */
  onWrite?: () => void;
};
```

`App` builds the scope from `selection` only for a data year (`year.type === 'data'`) and passes it, with `onOpenCurrencies={() => open('data/currencies')}` and `onWrite={selection.reloadYears}`, to the pages that depend on the year. The first such page comes with the Expenses page; Categories gets none of them.

### `ListConfig` and `DataPageConfig` (`src/pages/data/useDataPage.ts`)

Built on the shape of Release 5: `ListConfig` is the part `useDataPage(config, scope?)` uses, `DataPageConfig = ListConfig & the rest`, the answer type `TPage extends ListPage<TRow>` is generic, and the state has `answer: TPage | undefined`, the last answer to the current request, kept while the next one loads. New in `ListConfig`:

```ts
/**
 * The backend's filter for the panel's filters and the header's year and currency. The same filter goes to `list`,
 * to the selection of Bulk Update and Delete, and to Export, so they never reach records the table does not show.
 * Without it the panel's filters go as they are.
 */
query?: (filters: TFilter, scope: DataScope | undefined) => TQuery;
filters?: {
  defaults: TFilter;
  /** The filters after the header's year changes; for a filter that means nothing in the new year. */
  forYear?: (filters: TFilter, year: DataScope['year']) => TFilter;
};
/** Lists the filters and fields choose from, each loaded by its own call when the page opens and after every write. */
choices?: { [K in keyof TChoices]: () => Promise<TChoices[K]> };
```

```ts
// ExpensesPage, next item
query: ({ month, ...filters }, scope) => ({ ...filters, ...dateRange(scope!.year, month), currency: scope!.currency }),
filters: { defaults, forYear: (filters, year) => (year === 'all' ? { ...filters, month: 'all' } : filters) },
choices: {
  categories: async () => (await window.api.categories.list({ sortBy: 'name', size: ALL })).items,
  originalCurrencies: () => window.api.expenses.originalCurrencies(),
},
```

Rules of the hook:

- A change of `scope.year` applies `forYear`, clears the selection, and returns to page 1. A change of `scope.currency` only loads the rows again; the selection and the page stay.
- Until a choice loads, it is `undefined` in `choices`; a failed load leaves the previous value.

New in the rest of `DataPageConfig`:

```ts
/** The total block; only for an answer with a summary (`ListResult & { summary?: ListSummary }`). */
total?: { label: string };
/** The Edit values of a row, when they are not the row's fields as they are (an amount as typed text). */
valuesOf?: (row: TRow) => TValues;
filters?: { ...; render: (value: TFilter, onChange: (value: TFilter) => void, page: PageContext<TChoices>) => ReactNode };
import: { ...;
  /** Names in the wizard when they differ from the dialog labels. */
  labels?: Partial<Record<keyof TValues & string, string>>;
  /** Other headers a field is mapped from when no column has its key or name. */
  aliases?: Partial<Record<keyof TValues & string, string[]>>;
};

/** What the filters and fields of a page see besides their own value. */
export type PageContext<TChoices> = { choices: Partial<TChoices>; scope: DataScope | undefined };
```

- With `total` and a `scope`, `DataPage` shows `TotalBlock` between the title and the toolbar: `label`, `answer.summary.totalAmount`, `scope.currency`, `state.total`, `answer.summary.unconverted`, and `onOpenCurrencies`; zeros while there is no answer.
- The export file name has the year of a page with a `scope` and a selected year (`expenses-2025-2026-11-21.csv`); with All or without a `scope` it has none ([4.6](user-interface.md#46-csv-export)). The files of Download Duplicates and Download Errors never have the year.

### `Column` (`src/components/data/types.ts`)

```ts
/** The field the backend sorts by when it is not `id`: `category_id` for the Category column, which shows `category`. */
sortBy?: string;
```

The table's sort keeps the column `id`; `useDataPage` sends `column.sortBy ?? column.id`.

### Form fields (`src/components/data/form.ts`)

```ts
export type FieldControl<V, TValues> = {
  value: V;
  onChange: (value: V) => void;
  error?: string;
  disabled: boolean;
  /** Sets several fields at once, for example a category and its flags; in Bulk Update only the field's own value. */
  setValues: (patch: Partial<TValues>) => void;
};
render: (control: FieldControl<TValues[K], TValues>, page: PageContext<TChoices>) => ReactNode;

/** `value` may be worked out from the choices when the dialog opens: the first category. */
export type BulkField<TValues, TChoices> = {
  field: keyof TValues & string;
  value?: TValues[keyof TValues] | ((choices: Partial<TChoices>) => TValues[keyof TValues]);
};
```

- `RecordDialog` applies a patch of `setValues` to its values and clears the errors of the patched fields.
- `BulkUpdateDialog` applies only the patch's value of the field that called it; ticking and unticking fields is unchanged.
- Fix: in `BulkUpdateDialog`, ticking a checkbox field and then its value checkbox moves nothing in the dialog.

### `autoMap` (`src/csv/mapping.ts`)

`ImportField` gains `aliases?: string[]`. A column is mapped first by the key or the label of a field, as now; a field still unmapped is then mapped from the first column whose header is one of its aliases, ignoring case. A file exported from Expenses (`Date, Amount, Currency, Original Amount, Original Currency, ...`) maps Original Amount and Original Currency and leaves Amount and Currency as "Do not import"; a file with only Amount and Currency maps them to Original Amount and Original Currency.

### `Selection.reloadYears` (`src/layout/useSelection.ts`)

```ts
/** Loads the year list again; a selected data year no longer in it becomes the latest one. "All" stays. */
reloadYears: () => void;
```

A failed reload keeps the list shown.

## Data model

No changes.

## Module shape

```
src/
  App.tsx                         # DataScope from the selection for data years
  pages/data/useDataPage.ts       # DataScope, PageContext, ListConfig with query, forYear, choices; answer
  pages/data/DataPage.tsx         # scope, onOpenCurrencies, onWrite; TotalBlock; valuesOf; import labels and aliases; file name with the year
  components/data/form.ts         # setValues, PageContext in render, BulkField value from choices
  components/data/RecordDialog.tsx
  components/data/BulkUpdateDialog.tsx  # setValues of the own field; checkbox fields do not move the dialog
  components/data/types.ts        # Column.sortBy
  csv/mapping.ts                  # aliases
  layout/useSelection.ts          # reloadYears
docs/design/user-interface.md     # 4.5 file names; roadmap split
```

`PageContext` is defined in `components/data/form.ts`, since the fields of `components/data` take it. `DataScope` is defined in `pages/data/useDataPage.ts`; `PageContext` spells out the same shape, `{ year: number | 'all'; currency: string }`, so `components/` does not import from `pages/`.

Tests:

- `tests/component/pages/DataPage.test.tsx`: new; a test config with a fake `list`, `choices`, and writes.
- `tests/component/data/RecordDialog.test.tsx`, `BulkUpdateDialog.test.tsx`: `setValues`, bulk value from choices, the checkbox fix.
- `tests/unit/renderer/csv/mapping.test.ts`: aliases.
- `tests/component/layout/useSelection.test.tsx`: new; `reloadYears` through a small component that shows the hook.
- `tests/component/pages/CategoriesPage.test.tsx` unchanged and green.

## Boundaries

- [src/README.md](../../src/README.md):
  - `components/data` takes only props: `PageContext`, `setValues`, and `BulkField.value` are plain values and functions; nothing there reads `window.api` or the selection.
  - `pages/` and `layout/` know the app: `App` builds `DataScope`, a page's config calls `window.api` in `list`, `choices`, and writes.
  - `csv/` stays pure: `autoMap` takes the aliases as data.
  - No new component; the gallery is unchanged. `TotalBlock` is in it already.
- [user-interface.md 4.5](user-interface.md#45-csv-import-wizard): the downloads are named `{page}-duplicates-{today}.csv` and `{page}-errors-{today}.csv`.
- Roadmap: "Expenses page" is split into "Data page context" and "Expenses page".
