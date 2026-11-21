# Design: Original amounts toggle

Status: Approved (2026-11-21)

## Problem

A page with converted amounts shows each record twice: in the header's currency (Amount, Currency) and as entered (Original Amount, Original Currency). The user wants one pair of columns and one toggle in the header between the two, kept while moving between pages and used by every converted data page (Expenses now; Incomes, Taxes, Commissions, Dividends later).

## Public interface

### Selection (`src/layout/useSelection.ts`)

```ts
/** True while converted pages show amounts in the header's currency; false shows them as entered. */
converted: boolean;
setConverted: (converted: boolean) => void;
```

Starts `true`. Kept while moving between pages, like the year and the currency; not kept after the app closes.

### Toggle in the header (`src/layout/Header.tsx`, `BorderedIconButton`)

```ts
// BorderedIconButton
/** A toggle: `aria-pressed`, and `primary` with `on-primary` while pressed. */
pressed?: boolean;
```

Right after the Currency dropdown: a 34px `BorderedIconButton` with `ArrowLeftRight` (the icon of Data → Rates), named and tooltipped "Convert to {currency}" ("Convert to EUR").

- pressed (dark, `primary`): amounts in the header's currency, the default;
- not pressed (light, `surface`): original amounts and currencies.

Shown on every page, also where nothing is converted; a page with converted amounts uses the value it finds.

### `DataScope` and `Column.original`

```ts
// src/pages/data/useDataPage.ts
export type DataScope = { year: number | 'all'; currency: string; currencySymbol: string; converted: boolean };

// src/components/data/types.ts
/**
 * The field this column shows while the page shows original amounts, and the header of that field in an exported
 * file: Amount shows `original_amount`, Currency `original_currency`.
 */
original?: { id: string; header: string };
/** The header in an exported file when it is not `header`: "Converted Amount" for Amount. */
exportHeader?: string;
```

`App` puts `selection.converted` into the scope of data pages. Expenses:

```ts
{ id: 'amount', header: 'Amount', exportHeader: 'Converted Amount', kind: 'amount', sortable: true,
  original: { id: 'original_amount', header: 'Original Amount' } },
{ id: 'currency', header: 'Currency', exportHeader: 'Converted Currency', shortHeader: 'Ccy', kind: 'text',
  sortable: true, value: (row) => (row.amount === null ? null : row.currency),
  original: { id: 'original_currency', header: 'Original Currency' } },
```

The Original Amount and Original Currency columns and `Column.hiddenByDefault` are removed.

### What `converted: false` changes (`useDataPage`, `DataPage`)

Every column with `original`:

- shows `row[original.id]` in place of `value` or `row[id]`, so an unconverted record shows its amount and currency too;
- sorts by `original.id` when its header is clicked;
- is exported as `original.id`, headed `original.header`, so the file imports back into the page.

With `converted: true` an exported file heads these columns by `exportHeader`: Converted Amount and Converted Currency, which match no import field, so converted amounts are never imported as entered ones by accident.

The table headers (`AMOUNT`, `CCY`), the widths of the columns, the Columns dropdown (Amount, Currency), the search, and the total block are the same in both states.

### The toggle never loads the rows again

The sort holds the field the backend sorts by, set when a header is clicked: `amount` with converted amounts, `original_amount` with original ones. Switching the toggle keeps the rows, their order, the sort, the selection, and the page, and sends no request. A column shows the arrow only while it shows the field of the sort: after a switch the rows stay sorted by the other field and the arrow is hidden; switching back shows it again. Clicking the header then sorts by the shown field ascending, like a column that is not sorted.

`query` gets the scope without `converted`, as no backend request depends on it:

```ts
// src/pages/data/useDataPage.ts
query?: (filters: TFilter, scope: Omit<DataScope, 'converted'> | undefined) => TQuery;
```

### Import

Unchanged: the fields of Add / Edit, Bulk Update, and the import wizard keep the names Original Amount and Original Currency, with the aliases Amount and Currency. A file with Original Amount maps it; one with only Amount maps that; Converted Amount and Converted Currency match no field and are "Do not import", and mapping one by hand reads "Converted Amount → Original Amount".

## Data model

No changes. The backend already lists, sorts, and exports `original_amount` and `original_currency`.

## Module shape

```
src/
  components/base/IconButton.tsx      # BorderedIconButton.pressed
  components/data/types.ts            # Column.original, exportHeader; hiddenByDefault removed
  layout/useSelection.ts              # converted, setConverted
  layout/Header.tsx                   # the toggle after Currency
  App.tsx                             # converted in DataScope
  pages/data/useDataPage.ts           # DataScope.converted; the sort keeps its field
  pages/data/DataPage.tsx             # original values and export columns
  pages/ExpensesPage.tsx              # Amount and Currency with original and exportHeader
  gallery/                            # the pressed bordered icon button
docs/design/user-interface.md         # 2, 3.2 Header, 4.1, 4.6, 5.1
```

Tests:

- `tests/component/base/IconButton.test.tsx`: `pressed`.
- `tests/component/layout/App.test.tsx`: the toggle in the header on every page, kept between pages, used by Expenses.
- `tests/component/pages/DataPage.test.tsx`: values, sort, export with `converted: false`.
- `tests/component/pages/ExpensesPage.test.tsx`: the columns in both states; the export headers.
- `tests/component/gallery.test.tsx`: the pressed button.

## Boundaries

- [src/README.md](../../src/README.md): `components/` stays app-agnostic: `BorderedIconButton.pressed` and `Column.original` are plain props and data; `layout/` holds the state, `pages/data` decides what a column shows.
- New rule for converted pages: a column with a converted value names its original field in `original`; no page adds its own original columns.
- user-interface.md:
  - 2: a bordered icon button can be a toggle, `primary` while pressed.
  - 3.2 Header: the toggle after Currency, kept between pages.
  - 4.1: on pages with converted amounts, Amount and Currency follow the toggle.
  - 4.6: the export writes Converted Amount and Converted Currency, or with original amounts Original Amount and Original Currency.
  - 5.1: no Original Amount / Original Currency columns; Amount and Currency follow the toggle; the import note says a file exported with original amounts maps automatically and Converted Amount / Converted Currency map to nothing.
