# Design: Year and currency selection

Status: Approved (2026-11-18)

## Problem

Every data and report page shows its records for one year (or two, on comparison pages) in one display currency. The header must let the user pick them, keep the choice across pages by the rules of [user-interface.md 3.4](user-interface.md#34-year-filter), offer only currencies that have rates, and show the sync status of the rates ([3.2](user-interface.md#32-header)). Pages are still placeholders, so this item builds the shared state and the header; pages read it from Release 3 on.

## Public interface

### Backend (`electron/services/years.ts`)

`YearService.list(): YearPeriod[]`: with no records it returns the current year, `{ year, from: '{year}-01-01', to: today }`, instead of `[]`. Otherwise unchanged.

### Year rules (`src/layout/years.ts`)

```ts
export type PageType = 'data' | 'report' | 'comparison';
export type DataYearSelection = { type: 'data'; year: number | 'all' };
export type YearSelection =
  DataYearSelection | { type: 'report'; year: number } | { type: 'comparison'; a: number; b: number };

/**
 * The year selection on a page of another type, by the rules of user-interface.md 3.4.
 * @param selection - what is selected on the page being left.
 * @param pageType - the type of the page being opened.
 * @param yearList - every year of the list, oldest first.
 */
export function switchYearSelectionType(
  selection: YearSelection,
  pageType: PageType,
  yearList: number[],
): YearSelection;

/**
 * The year selection after the year list is reloaded: a year no longer in the list becomes the latest one.
 * @param selection - what is selected on the data page (only data pages change records).
 * @param yearList - the new year list, oldest first.
 */
export function refreshYearSelection(selection: DataYearSelection, yearList: number[]): DataYearSelection;
```

- Same type: the selection is returned unchanged.
- Data → Report: `all` becomes the latest year.
- Data or Report → Comparison: `b` is the selected year (`all` → latest), `a` the previous year in the list; with no earlier year `a` is the selected year and `b` the next one; with one year both are that year.
- Comparison → Data or Report: the later of `a` and `b`.
- `refreshYearSelection`: `all` and years still in the list stay.

`menu.ts` gains `pageTypeOf(page: PageId): PageType` and `tabOf(page: PageId): MenuTab`, both from the id prefix.

### Sync state (`src/layout/sync-state.ts`, `src/layout/SyncIndicator.tsx`)

```ts
export type SyncState = 'syncing' | 'missing' | 'outdated' | 'synced';
/** The first state of user-interface.md 3.2 Sync Indicator that applies. */
export function syncState(status: SyncStatus): SyncState;

export function SyncIndicator({ status, onOpen }: { status: SyncStatus; onOpen: () => void }): JSX.Element;
```

`syncing` when `status.syncing`; else `missing` when any currency has `missing`; else `outdated` when any has `outdated`; else `synced`. The component is an `IconButton` with the icon, tone, and tooltip of the state (`busy` for syncing); a click calls `onOpen`.

### Shared state (`src/layout/useSelection.ts`)

```ts
export type Selection = {
  /** False until the year list, the default currencies, and the sync status have loaded once. */
  ready: boolean;
  /** Message of a failed first load; the app cannot show pages then. */
  error: string | null;
  years: YearPeriod[]; // oldest first
  year: YearSelection; // of the type of `page`
  setYear: (year: YearSelection) => void;
  currencies: { code: string; disabled: boolean }[]; // default currencies in default order
  currency: string;
  setCurrency: (code: string) => void;
  sync: SyncStatus;
};
export function useSelection(page: PageId): Selection;
```

- On mount: `years.list()`, `currencies.defaultCodes()`, and `rates.syncStatus()` together. The year selection starts as `{ type: 'data', year: latest }` passed through `switchYearSelectionType` for the type of `page`; the currency is the first enabled one.
- A currency is disabled when its `syncStatus` entry has `noRates`. When the selected currency is disabled or no longer a default, the first enabled currency is chosen; with none enabled, the first default currency.
- `onSyncChanged` reloads `defaultCodes` and `syncStatus` (subscribed on mount, unsubscribed on unmount). `onDataChanged` is not used.
- When the type of `page` changes, `year` is passed through `switchYearSelectionType` in the same render, so a page never sees a selection of another type.
- A failed first load sets `error` to the message; a failed reload keeps the previous values.

### Base components (`src/components/base/`)

- `Select`: new `label` prop, the accessible name (`aria-label` of the trigger). `Option` gets `hint?: string`, shown as a `Tooltip` on the item. Disabled items stay greyed out and unselectable but keep pointer events, so their tooltip shows; Radix already ignores selection of a disabled item, which a test pins.
- `IconButton`: new `tone?: 'secondary' | 'success' | 'warning' | 'danger'` (icon color, `secondary` by default) and `busy?: boolean` (a 20px `Spinner` instead of the icon).
- `useLoadingIndicator(loading: boolean): boolean`: false until `loading` has lasted 300 ms; once true it stays true for at least 400 ms, then follows `loading`.

### Layout

`Header({ sidebarOpen, onToggleSidebar, selection, onOpenCurrencies })`: the right side, 12px apart, holds:

- **Year**:
  - `Select label="Year"`: on data pages "All" first, then the years newest first; on report pages the years only.
  - On comparison pages `Select label="Year A"`, "vs" in Body `text-muted`, `Select label="Year B"`.
- **Currency**: `Select label="Currency"` with the default currencies; a disabled one has the hint "Exchange rates for {CODE} are not downloaded yet."
- **Sync indicator**: `SyncIndicator` with `onOpen={onOpenCurrencies}`.

While `!selection.ready` the dropdowns are disabled without a value and the indicator is not shown.

`App`:

- `open(page)` sets the page and `tab = tabOf(page)`. The menu and the sync indicator (`open('data/currencies')`) both use it.
- The working area shows:
  - the `MessageBox kind="error" title="Could not load the app data"` with `error` when the first load failed;
  - a centered `Spinner` while `useLoadingIndicator(!ready && !error)` is true, even when the data is ready by then, so a shown spinner keeps its minimum time;
  - otherwise the page placeholder when `ready`, and nothing before.

### Gallery

The Base tab gets:

- `IconButton` in every tone and busy;
- `Select` with a disabled option that has a hint.

## Data model

No changes.

## Module shape

```
electron/services/years.ts       # current year when there are no records
src/
  App.tsx                        # useSelection, open(page), working area states
  components/base/
    Select.tsx                   # label, Option.hint
    IconButton.tsx               # tone, busy
    useLoadingIndicator.ts       # new, exported from index.ts
  layout/
    years.ts                     # new: year selection types and rules
    useSelection.ts              # new
    sync-state.ts                # new: syncState
    SyncIndicator.tsx            # new: SyncIndicator
    Header.tsx                   # right side
    menu.ts                      # pageTypeOf, tabOf
```

Tests:

- `tests/unit/years/years.list.test.ts`: the empty case now expects the current year.
- `tests/unit/renderer/years.test.ts` and `sync-state.test.ts`.
- `tests/component/base/Select.test.tsx`, `IconButton.test.tsx`, `useLoadingIndicator.test.tsx`.
- `tests/component/layout/App.test.tsx`: the header through `App` with the fake `window.api`.
- `tests/component/gallery.test.tsx`.

No new dependency.

## Boundaries

- [src/README.md](../../src/README.md):
  - `window.api` is called only from `layout/` (`useSelection`); `Header` and `SyncIndicator` get data by props.
  - `components/base` gets no app knowledge: `tone`, `busy`, `hint`, and `useLoadingIndicator` are general.
  - Colors come only through roles: `tone` maps to `text-success`, `text-warning`, `text-danger`, `text-text-secondary`.
  - The README structure gains `layout/` files only in its comment; there are no rule changes.
- [electron/README.md](../../electron/README.md): no rule changes. `YearService` still only reads.
- Docs: the behavior is in [user-interface.md](user-interface.md) 2 (Loading indicator, Single-select dropdown, Header icon button), 3.1–3.4. The roadmap item is checked.
