# Design: Sync status and Sync rates

Status: Approved (2026-11-21)

## Problem

The Currencies page shows which currencies lack exchange rates and lets the user download them. Each row shows the sync status of its currency, and a Sync rates button starts a sync of every currency. Both follow the sync state the header already loads, so a background download (after Add to Default Currencies, or at the start of the app) shows on the page too.

## Public interface

No backend change: `rates.syncStatus`, `rates.syncAll`, and `onSyncChanged` already exist.

### `Page` (`src/App.tsx`)

```ts
function Page({ page, selection }: { page: PageId; selection: Selection }): JSX.Element;
```

- `Page` receives the whole `selection`, so every release builds what its page needs from it.
- Currencies gets `<CurrenciesPage sync={selection.sync} onDefaultsChanged={selection.reloadCurrencies} />`.

### `CurrenciesPage` (`src/pages/CurrenciesPage.tsx`)

```ts
export type CurrenciesPageProps = {
  /** Sync status of every currency from the header's selection; `undefined` until it is known. */
  sync: SyncStatus | undefined;
  onDefaultsChanged: () => void;
};
```

- **Status column**, last, id `status`, header "Status", kind `status`. Its cell finds the row's code in `sync.currencies`:
  - `sync` is `undefined`, the code is not listed, or `status` is `null`: the cell is empty, also while that currency syncs.
  - Otherwise a `SyncBadge` with `state` = the status and the tooltip lines of 5.3, Sync Status of a Currency.
  - While the currency's `syncing` is true, the badge shows a turning `RefreshCw`, "Syncing...", and the tooltip "Syncing exchange rates..." in the color of its status, at least 400 ms (`useLoadingIndicator(syncing, { showAfter: 0 })`). A newly added default currency is `missing` and turns red.
  - The cell is a small component (`CurrencyStatus`, local to the page) so each row has its own 400 ms timer.
  - Not sortable, not searched; listed in the Columns dropdown and can be hidden, like the other columns.
- **Sync rates** in the toolbar's `actions`: `Button variant="success" toolbar icon={RefreshCw}`.
  - Turning (`spinning`), disabled, and "Syncing..." while `starting || sync?.syncing === true`, at least 400 ms; otherwise "Sync rates".
  - `starting` is true from the click until `rates.syncAll()` settles, so the button changes at once, before the first `onSyncChanged`.
  - Opened while a background sync runs, the button is turning and disabled from the first render.
  - The result of `syncAll` is not shown: no dialog for failed pairs or a rejected call. The statuses in the header and the table show what is missing.
- No refresh pill: the table shows no converted amounts, and the statuses follow `sync` by themselves. `state.stale` is not used.

### `ColumnKind` `status` (`src/components/data/types.ts`, `table-styles.ts`)

- A new kind for sync badges: `font-body`, left aligned, with a least width that holds the widest badge text ("Outdated rates"), so the column does not change width when a status changes or a cell is empty.

### `Button` (`src/components/base/Button.tsx`)

```ts
/** The icon turns, for a running process such as Syncing... of Sync rates. */
spinning?: boolean;
```

- With `spinning`, the icon has `animate-spin`. Shown in the gallery as a turning disabled success button.

### Specification (`docs/design/user-interface.md`)

- 5.3 Sync Rates: the button is always Sync rates or Syncing...; the "Synced" control and the "Sync Failed" dialog are removed; the statuses show what is still missing. The button is also turning and disabled while a background download runs.
- 5.3: Currencies shows no refresh pill ([4.9](user-interface.md#49-exchange-rates-updated)), since it shows no converted amounts.
- 5.3 Sync Status of a Currency: before the sync status is known, the Status cells are empty.
- 2.3: Sync Failed is removed from the list of alert dialogs.
- 8 Roadmap: the item text loses "Sync Failed dialog"; the box is ticked.

## Data model

No change.

## Module shape

- `src/App.tsx`: `Page` takes `selection`.
- `src/pages/CurrenciesPage.tsx`: Status column with `CurrencyStatus`, Sync rates button.
- `src/components/data/types.ts`, `src/components/data/table-styles.ts`: kind `status`.
- `src/components/base/Button.tsx`: `spinning`.
- `src/gallery/Gallery.tsx`, `src/gallery/TableExamples.tsx`: the spinning success button; the currencies example gets a Status column.

## Boundaries

- `components/` knows nothing about the app: `Button` takes `spinning`, `SyncBadge` takes its state; the page reads `sync` and calls `window.api.rates.syncAll`.
- Only types from `@services` (`SyncStatus`).
- A new state of a component (spinning button, `status` column) is in the gallery in the same commit.
- Tests: the page behavior through `tests/component/pages/CurrenciesPage.test.tsx` with `installFakeApi`; the wiring of `sync` from the header through `tests/component/layout/App.test.tsx`; `spinning` in `tests/component/base/Button.test.tsx`.
