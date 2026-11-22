# Design: Currencies page

Status: Approved (2026-11-21)

## Problem

Data → Currencies still shows a placeholder. The user needs the page of [user-interface.md 5.3](user-interface.md#53-currencies) to choose the default currencies and their order, which are the list of the header currency selector. This item builds the table with the star and order buttons, the Add to Default Currencies dialog, and the immediate update of the header list. The Status column, Sync rates, and Sync Failed come in the next item of Release 5.

## Public interface

### `CurrencyService.list` (backend, changed)

```ts
// electron/services/currencies.ts
override list(options?: ListOptions<...>): ListResult<CurrencyDto> & { defaultCount: number };
```

- `defaultCount` is the number of default currencies, whatever the search and the page. With it the page knows the last default currency without loading every row.
- Rows, search, page, and the default order (default currencies by `priority`, then the others by code) stay as they are.

### `useDataPage` (`src/pages/data/`, changed)

The part of the config the hook reads becomes its own type, and the answer of `list` is generic, so a page can read fields of it beyond the rows.

```ts
export type ListPage<TRow> = { items: TRow[]; total: number };

export type ListConfig<TRow, TFilter extends object, TPage extends ListPage<TRow> = ListPage<TRow>> = {
  list: (request: ListRequest<TRow, TFilter>) => Promise<TPage>;
  defaultSort?: Sort;
  /** Without filters the request carries none. */
  filters?: { defaults: TFilter };
  /** Rows per page when the page opens; 10 when not given. */
  pageSize?: number;
};

export type DataPageConfig<TRow, TFilter, TValues> = ListConfig<TRow, TFilter> & {
  /* title, columns, filters.render, fields, create, update, ... as now */
};

export function useDataPage<TRow extends { id: number }, TFilter extends object, TPage extends ListPage<TRow>>(
  config: ListConfig<TRow, TFilter, TPage>,
): DataPageState<TRow, TFilter> & {
  /** The whole last answer to the current request, kept while the next one loads, like `rows`; `undefined` before the first one and after a failed one. */
  answer: TPage | undefined;
};
```

`DataPage` and `CategoriesPage` work as before.

### `DataTable` and `Column` (`src/components/data/`, changed)

```ts
export type Column<TRow> = {
  // id, header, kind, value, sortable as now
  /** Own content of the cell in place of the format of its kind, for example a button. */
  render?: (row: TRow) => ReactNode;
};

export type DataTableProps<TRow> = {
  // ...
  /** Without it: no checkbox column. */
  selection?: Selection;
  onSelectionChange?: (selection: Selection) => void;
  /** Without it: no edit column, and a double-click on a row does nothing. */
  onEdit?: (row: TRow) => void;
};
```

The Columns dropdown lists every column, those with `render` too. Both new states are in the gallery.

### `RowIconButton` (`src/components/base/`, changed)

```ts
export type RowIconButtonProps = /* as now */ {
  /** Filled `primary` icon and `aria-pressed`: the star of a default currency. */
  pressed?: boolean;
};
```

Without `pressed` the button is as now (`text-faint`, `text` on hover). In the gallery with both states.

### `useSelection` (`src/layout/`, changed)

```ts
export type Selection = {
  // ... as now
  /** Loads the default currencies and the sync status again, after the Currencies page changed the defaults. */
  reloadCurrencies: () => void;
};
```

A failed reload keeps what is shown, as after a sync event. The choice of the selected currency stays as it is: it is kept while it is an enabled default currency, else the first enabled one, else the first one ([3.2](user-interface.md#32-header)).

### `CurrenciesPage` (`src/pages/`)

```tsx
export function CurrenciesPage(props: { onDefaultsChanged: () => void }): JSX.Element;
```

`App` shows it for `data/currencies` and passes `selection.reloadCurrencies`.

Layout: the title "Currencies", `DataToolbar` with Search and Columns (no filters, no selection bar, no actions yet), `DataTable` without selection and edit, `Pagination`. It is built from these parts directly, not with `DataPage`, which has the header buttons and the selection bar.

State: `useDataPage({ list: (r) => window.api.currencies.list(r), pageSize: 100 })`, with no `defaultSort`, so the backend's fixed order applies. No column is sortable.

Columns: Default, Order, Code, Name, Symbol.

| Column  | Cell                                                                                                                                  |
| ------- | ------------------------------------------------------------------------------------------------------------------------------------- |
| Default | `RowIconButton` with `Star`; `pressed` for a default currency. Label "Remove from default currencies" or "Add to default currencies". |
| Order   | For a default currency: `ChevronUp` "Move up" and `ChevronDown` "Move down". Empty for the others.                                    |
| Code    | `text`                                                                                                                                |
| Name    | `text`                                                                                                                                |
| Symbol  | `text`                                                                                                                                |

Disabled buttons, with `count = answer.defaultCount`:

- every star and order button: while a change runs (`busy`) and before the first answer;
- ▲ of the currency with `priority === 1`;
- ▼ of the currency with `priority === count`;
- the star of a default currency when `count === 1`.

A change:

1. Calls `favorite`, `unfavorite`, `moveUp`, or `moveDown` with the row's id; `busy` is true until step 3.
2. When the result is not `ok`, or the call rejects, the alert dialog "Could not Update Currencies" opens: Danger, `CircleAlert`, the messages of the issues one per line, and **OK**.
3. Whatever the result: `reload()` of the table and `onDefaultsChanged()`.

No row moves before the backend answers.

Adding: an outlined star opens the dialog "Add to Default Currencies" with the text of [Default Currencies](user-interface.md#default-currencies) and **Cancel** / **Add** (primary). **Add** runs `favorite` as a change, with the dialog `busy` meanwhile (X, Esc, and Cancel do nothing), then closes it. Removing (a filled star) and moving run at once, without a dialog.

The year filter is shown and not read. Leaving the page resets the search, the columns, and the page, as on every data page (`key={page}` in `App`).

### `user-interface.md` (changed)

- 5.3 Default Currencies: when the backend refuses a change of the defaults, the alert dialog "Could not Update Currencies" (Danger, `CircleAlert`) shows its message with **OK**, and the table shows the stored state.
- 2.3: "Could not Update Currencies" joins the list of alert dialogs.
- 2 Components, Row icon button: also used for the star and the order buttons of Currencies; a pressed one has a filled `primary` icon.

## Data model

No change.

## Module shape

- `electron/services/currencies.ts`: `list` with `defaultCount`.
- `src/pages/data/useDataPage.ts`: `ListConfig`, `pageSize`, generic answer.
- `src/components/data/DataTable.tsx`, `src/components/data/types.ts`: optional selection and edit, `Column.render`.
- `src/components/base/Button.tsx`: `RowIconButton.pressed`.
- `src/layout/useSelection.ts`: `reloadCurrencies`.
- `src/pages/CurrenciesPage.tsx`: new, with the Add to Default Currencies dialog in the same file.
- `src/App.tsx`: the page for `data/currencies`.
- `src/gallery/`: the table without selection and edit, a column with `render`, the pressed row icon button.

No new domain or folder.

## Boundaries

- [electron/README.md](../../electron/README.md): `CurrencyService` keeps reading through its repository; `list` stays in `methods`, so no contract change.
- [src/README.md](../../src/README.md): `components/` stay props-only; the star color is a `RowIconButton` prop, not a `className`. `pages/` call `window.api`. A new state of a component is in the gallery in the same commit.
- Tests: `defaultCount` at the service level in `tests/unit/currencies/`; page behavior in `tests/component/pages/CurrenciesPage.test.tsx` with `installFakeApi`; the new `DataTable` and `RowIconButton` states in `tests/component/data/` and `tests/component/base/`; the header list after a change through `App` in `tests/component/layout/App.test.tsx`.
