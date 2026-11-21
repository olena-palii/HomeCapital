# Design: Data changed notice

Status: Approved (2026-11-21)

## Problem

The main process sends `data-changed` after every write of rates (manual, import, sync, the background download of lacking rates), many times in a row during a sync. Converted amounts on an open page are then out of date. A page never changes its numbers under the reader, so it keeps them and says that rates were updated, with a Refresh button. This behavior is shared by every page that shows converted amounts: data pages now, report and comparison pages when they are built.

## Public interface

### `useDataChanged` (`src/pages/useDataChanged.ts`)

```ts
export type DataChanged = {
  /** True after `data-changed` arrived, until the page loads its data again. */
  stale: boolean;
  /** The page loads its data again: the notice goes away. */
  clear: () => void;
};

/**
 * @param deps - what the data of the page depends on, for example `[year, currency]`: a change clears `stale` in the
 *   same render, since the page loads its data again.
 */
export function useDataChanged(deps?: unknown[]): DataChanged;
```

- Subscribes to `window.api.onDataChanged` on mount and unsubscribes on unmount, so a page opened later starts with `stale = false`.
- An event only sets `stale = true`; it never loads anything. Many events stay one `stale`.
- A change of any value in `deps` (compared with `Object.is`) sets `stale = false` in the same render, so the notice never shows over the newly loaded numbers.
- `clear()` sets `stale = false`.

```mermaid
flowchart TD
  rates["Rates written<br/>data-changed event"] --> hook
  deps["Year or currency changed<br/>in the header"] --> hook
  hook["useDataChanged([year, currency])<br/>event: stale = true<br/>deps change: stale = false"]
  hook --> shown["Pill shown<br/>numbers stay as they were"]
  hook --> hidden["Pill hidden<br/>page loads new numbers"]
```

### `RefreshPill` (`src/components/base/RefreshPill.tsx`)

```ts
export type RefreshPillProps = { onRefresh: () => void };
export function RefreshPill({ onRefresh }: RefreshPillProps): JSX.Element;
```

- The page renders it only while `stale`. It is the last child of a page column that is at least as tall as the working area (`flex min-h-full flex-col`), outside the column that has the gap between the parts of the page.
- It renders a sticky wrapper at the bottom of that column (`sticky bottom-0 mt-auto pt-4`) with the pill centered in it. Chrome measures sticky from the scroll container's padding edge, so the pill stays on the working area's 24px bottom padding over the content while the page scrolls, and sits at the bottom of a short page too. At the end of the page the wrapper's room puts the pill 16px under the content, so it never covers the pagination or the last section. The wrapper lets clicks through (`pointer-events-none`, the pill `pointer-events-auto`). It lies under the overlay of dialogs.
- Look: `primary` background, `on-primary` text, full radius, `shadow-lg`; an `Info` icon, "Exchange rates were updated" in Label style, and a **Refresh** button with a `RefreshCw` icon, outlined in `on-primary`, `primary-hover` on hover, pointer cursor, focus ring. The pill has `role="status"`. No close button.
- In the gallery (Base tab) inside a box that scrolls like the working area, with its bottom padding.

### Data pages (`src/pages/data/`)

- `useDataPage` calls `useDataChanged([request])`: every new request (search, filter, sort, page, rows per page, a write, Refresh) reads the new rates, so it clears `stale`. A page whose request depends on the year and currency gets that rule through the same request.
- `DataPageState` gets `stale: boolean`. Refresh is the existing `reload()`: the same request again, so the search, filters, open filter panel, sort, columns, rows per page, page, and selection stay. If the page no longer exists, the existing rule moves to the last page.
- `DataPage` lays the page out as `flex min-h-full flex-col` around the existing `flex flex-col gap-4` column and renders `RefreshPill` after it while `state.stale`, with `onRefresh={state.reload}`.

### Specification (`docs/design/user-interface.md`)

- 2 Components: a **Refresh pill** row with the look above.
- New 4.9 Exchange Rates Updated: the rule for data, report, and comparison pages: the page keeps its numbers and shows the refresh pill; the pill goes away when the page loads its data again (Refresh, a change of the year or currency, and on a data page any other load of the rows); Refresh on a data page keeps the search, filters, sort, page, and selection. 4.1 and 4.7 link to it.
- 5.3 Sync Rates: "After a sync, data pages and reports show the newly converted amounts after Refresh ([4.9])."
- 8 Roadmap: new Release 3.1: Data Changed Notice with one item; Release 5 loses "reload of data pages after a sync".

## Data model

No change.

## Module shape

- `src/pages/useDataChanged.ts`: the hook, shared by every page (`pages/data/`, later `pages/reports/`). `src/README.md` lists it under `pages/`.
- `src/components/base/RefreshPill.tsx`, exported from `components/base/index.ts`.
- `src/pages/data/useDataPage.ts`, `src/pages/data/DataPage.tsx`: use them.
- `src/gallery/Gallery.tsx`: the pill in the Base tab.

## Boundaries

- `components/` knows nothing about the app: `RefreshPill` takes only `onRefresh` and never reads `window.api`. The subscription lives in `pages/`, which knows the app.
- Colors only through role classes; text style through `font-label`; icons from `lucide-react` sized with `size-*`.
- A new component in `components/` is in the gallery in the same commit.
- Tests: `tests/component/pages/useDataChanged.test.tsx` through a harness component and `installFakeApi().emitDataChanged`; `tests/component/base/RefreshPill.test.tsx`; the data page behavior through `CategoriesPage`; the gallery in `tests/component/gallery.test.tsx`.
