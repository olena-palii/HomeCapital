# Design: Rates page

Status: Approved (2026-11-22)

## Problem

Data → Rates still shows a placeholder. The user needs to see the stored exchange rates of a year, find a pair, correct a downloaded rate by hand, delete rates, and import or export them. The backend already lists, writes, imports, and exports rates; this item adds the page, the few backend pieces it needs, and section 5.4 of [user-interface.md](user-interface.md). The roadmap stops numbering releases, since releases not done yet ship in any order.

## Public interface

### `RateService` (backend, changed)

```ts
// electron/services/rates.ts
/** Every currency with a stored rate, in either column: default currencies in default order, then the others A→Z. */
currencies(): string[];
```

- `searchColumns` becomes `['date', 'from_currency', 'to_currency']`: a partial, case-insensitive match on the date as stored or on either code, so `2026-03` finds March 2026.
- `export` writes the `origin` column as `Entered`, `Fetched`, `Imported`, or `Preloaded` (`manual` is "entered", as in [rates.md](../rates.md)). Every other column is written as now. `ImportService.formatField` becomes `protected` so `RateService` overrides it for `origin` only.
- `list`, `batchDelete`, and `export` also take `origin?: Origin[]`: rates of any of these sources; an empty list, or none, means every source; a value that is not a source is ignored. `RateService` overrides `toRepoFilter` to add it as a `oneOf` on `origin`, and widens the three signatures with a thin override, so the renderer's `Api` types carry it.
- Import ignores a column named Source or origin, as now.
- `create`, `update`, `import`, `describe`, and their errors stay as they are. `batchUpdate` keeps answering `Batch update is not supported`.

### IPC contract (changed)

```ts
// electron/ipc/contract.ts
rates: [...crud, 'currencies', 'syncStatus', 'syncAll'],
```

### Rate format (`src/format/`, changed)

```ts
// configs.ts
rateDecimals: 6,

// formatters.ts
/** Rate as shown to the user: up to six decimals without trailing zeros, with thousands separators (`48.9`, `0.020449`, `1,234.5`). */
export function formatRate(value: number): string;
```

### `Column` kind `rate` (`src/components/data/`, changed)

```ts
export type ColumnKind = /* as now */ 'rate';
```

A `rate` cell is `formatRate(value)`, Numeric style, right-aligned, with the sort arrow before the header text, like `amount`; least width fits `100,000.000000`. Shown in the gallery table.

### `SearchMultiSelect` (`src/components/base/`, new)

```ts
export type SearchMultiSelectProps<V extends string> = {
  value: readonly V[];
  onChange: (values: V[]) => void;
  /** `description` is shown after the label in the list only, such as a currency's name. */
  options: readonly { value: V; label: string; description?: string }[];
  /** Label while nothing is chosen, such as "All currencies". */
  placeholder: string;
  /** Label while everything is chosen. */
  allLabel: string;
  /** Placeholder of the search field in the list. */
  searchPlaceholder?: string;
  /** Accessible name of the trigger. */
  'aria-label'?: string;
};
```

A multi-select dropdown ([user-interface.md 2.1](user-interface.md#21-multi-select-dropdown)) with a search field at the top of the list, like `SearchSelect`. The trigger and its labels are those of `MultiSelect`. The search matches the label or the description, partly and ignoring case; options that do not match are hidden, chosen or not, and stay chosen. Select all is shown only while the search is empty. "No matches" shows when nothing matches, as in `SearchSelect`. Shown in the gallery: closed, open with names, searched, and with some chosen.

### `currencyChoices` (`src/pages/`, new; moved from `ExpensesPage`)

```ts
// src/pages/currency-choices.ts
/** Every currency with its name, the default ones first in default order, then A→Z. */
export function currencyChoices(): Promise<{ code: string; name: string }[]>;
```

Expenses' Original Currency field, the From and To fields of Rates, and the names in the From and To filters use it.

### `RatesPage` (`src/pages/`)

```tsx
export function RatesPage(props: {
  /** The header's year and currency; only the year is read. */
  scope: DataScope;
  /** Default currency codes in default order when the page opened: From and To of a new rate. */
  defaultCodes: string[];
  /** Called after every write: rates decide which default currencies are enabled and the sync status. */
  onWrite: () => void;
}): JSX.Element;
```

A `DataPage` with this config:

| Part         | Value                                                                                                                                                                                                                                                                                                                                                                                     |
| ------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Title        | Rates; record name "rate"                                                                                                                                                                                                                                                                                                                                                                 |
| Total        | None                                                                                                                                                                                                                                                                                                                                                                                      |
| Query        | `date_from` / `date_to` of the selected year (none for All), `from_currency`, `to_currency`, `origin`                                                                                                                                                                                                                                                                                     |
| Default sort | Date, newest first (the backend then orders by From and To)                                                                                                                                                                                                                                                                                                                               |
| Columns      | Date (`date`), From (`text`, `from_currency`), To (`text`, `to_currency`), Rate (`rate`), Source (`text`, `origin` shown as Entered / Fetched / Imported / Preloaded); all sortable                                                                                                                                                                                                       |
| Filters      | From and To: `SearchMultiSelect` over `rates.currencies()` in its order, each with its name from `currencies`, placeholder and all label "All currencies", search "Search currency..."; hidden while the list is empty. Source: `ToggleGroup type="multiple"` Entered / Fetched / Imported / Preloaded, sent as `manual` / `fetched` / `imported` / `preloaded`. None selected by default |
| Choices      | `rateCurrencies: rates.currencies()`, `currencies: currencyChoices()`; loaded when the page opens, after every write, and on Refresh                                                                                                                                                                                                                                                      |
| Fields       | Date (`DateField`, yesterday, from 1999-01-01 to today); From and To in one row (`SearchSelect` over `currencies`, `defaultCodes[0]` and `defaultCodes[1]`, empty To with one default currency); Rate (`AmountInput`, empty, placeholder `0.00`)                                                                                                                                          |
| Row name     | `{date} {from} → {to} {rate}`, the rate through `formatRate`                                                                                                                                                                                                                                                                                                                              |
| Bulk         | None: the selection bar shows Delete only                                                                                                                                                                                                                                                                                                                                                 |
| Delete       | `rates.batchDelete`; no Cannot Delete                                                                                                                                                                                                                                                                                                                                                     |
| Export       | `rates.export`; file `rates-{year}-{today}.csv` / `rates-{today}.csv`                                                                                                                                                                                                                                                                                                                     |
| Import       | Required `date`, `from_currency`, `to_currency`, `rate`; no optional fields; aliases From ← `From Currency`, `Base`; To ← `To Currency`, `Quote`                                                                                                                                                                                                                                          |

The values go to the backend as typed, the rate as a number (text that is not a number as typed, an empty rate as `null`), as on Expenses. The backend's errors show as they come: `Rate must be greater than 0`, `Cannot convert USD to USD: currencies must differ` under To, `Date cannot be in the future: ...`, and `Duplicate entry` in the message box when an edit moves a rate onto a stored date and pair. Add onto a stored date and pair replaces that rate.

The refresh pill works as on every data page: rates written in the background keep the rows and show it. A write of the page itself sends `data-changed` before its answer; the reload after the write is a new request, which clears the pill, so none is left.

`App` shows it for `data/rates` while the year is of the data type, with the scope of Expenses, `selection.currencies` codes, and `onWrite = selection.reloadCurrencies`. The year list is not reloaded: rates are not part of it.

### `user-interface.md` (changed)

- 1.4 Value Formats: the Rate row.
- 5.4 Rates: the page card (properties, columns, filters, search, dialog, delete constraints, import notes, Exchange Rates Updated), as agreed; From and To are multi-select dropdowns with search, Source a toggle group.
- 2.1 Multi-select Dropdown: the variant with a search field, for long lists such as currencies.
- 8 Roadmap: releases without numbers, split into Done and Planned; the opening says releases not done yet are independent and ship in any order, the version given when one ships; the Planned release Rates with the item Rates page.

### `rates.md` (changed)

- List and browse: search also matches part of the date; the source filter; the list of currencies with stored rates.
- Export: the source is written as Entered, Fetched, Imported, or Preloaded.

## Data model

No change.

## Module shape

- `electron/services/rates.ts`: `currencies`, `searchColumns`, `formatField` for `origin`, the `origin` filter.
- `electron/services/core/service.ts`: `formatField` becomes `protected`.
- `electron/ipc/contract.ts`: the rate methods.
- `src/format/configs.ts`, `src/format/formatters.ts`: `rateDecimals`, `formatRate`.
- `src/components/data/types.ts`, `table-styles.ts`, `table-cells.tsx`, `DataTable.tsx`: kind `rate`.
- `src/components/base/SearchMultiSelect.tsx`: new, exported from the barrel.
- `src/pages/currency-choices.ts`: new; `ExpensesPage` uses it.
- `src/pages/RatesPage.tsx`: new.
- `src/App.tsx`: the page for `data/rates`.
- `src/gallery/pages/Data.tsx`: a rate column in the sample table.
- `src/gallery/pages/Dropdowns.tsx`: `SearchMultiSelect`.

No new domain or folder.

## Boundaries

- [electron/README.md](../../electron/README.md): `RateService` reads through its repository (`distinct`), never SQL. `origin` stays system-set; the export only names it. New renderer calls are listed in `methods`.
- [src/README.md](../../src/README.md): `SearchMultiSelect` is a props-only base component built on Radix like `SearchSelect`, in the gallery in the same commit; the rate is shown only through `formatRate`; `components/data` gets the kind as a prop, with no app knowledge; the new kind is in the gallery in the same commit. `pages/` call `window.api`.
- Tests: `currencies`, search by date, the source filter, and the exported source at the service level in `tests/unit/rates/`; `SearchMultiSelect` in `tests/component/base/`; `formatRate` in `tests/unit/renderer/`; the `rate` kind in `tests/component/data/`; page behavior in `tests/component/pages/RatesPage.test.tsx` with `installFakeApi`; the page and the header reload after a write through `App` in `tests/component/layout/App.test.tsx`.
