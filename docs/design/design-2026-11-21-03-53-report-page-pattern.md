# Design: Report page pattern

Status: Approved (2026-11-21)

## Problem

Every report and comparison page is a column of sections that load backend results for the year and currency of the header, each with a title, an export button, and loading, empty, and error states ([user-interface.md 4.7](user-interface.md#47-report-page)). Background rate downloads change converted amounts while a report is open, so the page has to say its numbers are out of date without changing them under the reader. This item builds that frame once, so the Expenses report and the comparison pages only place their charts and tables in it.

## Public interface

### `useReport` (`src/pages/reports/useReport.ts`)

```ts
/** One backend call of a report page. */
export type ReportLoader<T> = {
  /** The backend call, for example `() => window.api.expenseReports.summary({ ...range, currency })`. */
  load: () => Promise<Result<T>>;
  /** Whether the data has nothing to show: the section shows its empty state. */
  isEmpty: (data: T) => boolean;
};

/** The calls of a report page by key, `T` giving the data of each. */
export type ReportLoaders<T> = { [K in keyof T]: ReportLoader<T[K]> };

export type Report<T> = {
  /** The state of each call, under the key of its loader. */
  data: { [K in keyof T]: ReportData<T[K]> };
  /** True after rates were written in the background, until the next load. */
  stale: boolean;
  /** Loads every call again. */
  refresh: () => void;
};

/**
 * Loads the calls of a report page and keeps them current.
 * @param deps - what the calls depend on, `[year, currency]`: a change loads every call again.
 * @param loaders - the calls of the page, by key.
 */
export function useReport<T extends Record<string, unknown>>(deps: unknown[], loaders: ReportLoaders<T>): Report<T>;
```

- **Load.** On mount and on every change of `deps`, every call loads; `refresh()` does the same. Only the answer to the latest load of a call is shown: an earlier answer that arrives later is dropped.
- **States** of one call:
  ```ts
  export type ReportData<T> =
    | { status: 'loading'; previous?: T } // `previous`: the data shown before, while it reloads
    | { status: 'ready'; data: T }
    | { status: 'empty' }
    | { status: 'error' };
  ```
  `{ ok: false }` and a rejected call are both `error`; the main process logs the reason. `previous` is set only when the call was `ready` before.
- **Stale.** `window.api.onDataChanged` sets `stale`; it loads nothing. Any load (a change of `deps` or `refresh()`) clears it. Many events in a row are one `stale`.
- `loaders` may be a new object on every render; only `deps` and `refresh()` start a load.

`ReportData` is declared in `components/reports` (below) and re-used here.

### `ReportPage` (`src/components/reports/ReportPage.tsx`)

```ts
export type ReportPageProps = {
  /** "Expenses Report", "Expenses Comparison". */
  title: string;
  /** Shows the pill "Exchange rates were updated" with Refresh. */
  stale?: boolean;
  onRefresh?: () => void;
  /** The sections. */
  children: ReactNode;
};
```

- Title in Title `text`, then the sections, XXL (32px) between all of them.
- **Refresh pill**, while `stale`: at the bottom center of the working area, on its 24px bottom padding, over the content; it stays there while the page scrolls and takes no room in the column. `primary` background, `on-primary` text, full radius, large shadow; an `Info` icon, "Exchange rates were updated" (Label), and a "Refresh" button with a `RefreshCw` icon (outlined in `on-primary`, `primary-hover` on hover, focus ring). `role="status"`, so a screen reader announces it. No close button: it goes away when the page loads again.

### `ReportSection` (`src/components/reports/ReportSection.tsx`)

```ts
export type ReportSectionProps<T> = {
  title: string;
  data: ReportData<T>;
  /** Text of the empty state, for example "No data available for 2025". */
  empty: string;
  /** Height of the content area while there is no content (first load, empty, error), for example 180 for a donut. */
  minHeight: number;
  /** Label of the export button: "Export PNG" or "Export CSV". No button without it. */
  exportAs?: 'png' | 'csv';
  onExport?: () => void;
  /** The content, from the loaded data. */
  children: (data: T) => ReactNode;
};
```

- **Title row**: title in Heading `text` on the left; on the right the export button, Secondary, `wide`, `Download` icon. L (16px) from the title row to the content. No frame and no note.
- **Content** by `data`:
  - `ready`: `children(data)`.
  - `loading` without `previous` (first load): an empty area `minHeight` high; after 300 ms a spinner in its middle, shown at least 400 ms (`useLoadingIndicator`).
  - `loading` with `previous` (reload): `children(previous)`; after 300 ms it fades to 50%, does not react to the pointer, and a spinner sits in its middle, at least 400 ms.
  - `empty`: `EmptyState` with `empty`, `minHeight` high.
  - `error`: `EmptyState` with `CircleAlert`, tone `danger`, "Could not load the report", `minHeight` high. No retry: the next change of year or currency, or Refresh, loads again.
- **Export button** is enabled only in `ready`.

## Data model

No change.

## Module shape

- `src/components/reports/`: `ReportPage.tsx`, `ReportSection.tsx` (with `ReportData`), exported from `index.ts`.
- `src/pages/reports/useReport.ts`: new folder `pages/reports`, the shared report page state, as `pages/data` is for data pages; `src/README.md` lists it.
- Gallery, Reports tab (`src/gallery/ReportExamples.tsx`), states given as static `ReportData`:
  - `ReportSection` with a donut: ready; first load; reload; empty; error; without an export button.
  - `ReportPage` "Expenses Report" with two sections.
  - `ReportPage` with `stale`, in a 400px frame that scrolls, to show the pill staying at the bottom.
- [user-interface.md](user-interface.md) changes:
  - 1.1 `text-muted` and 1.2 Caption lose "notes under reports"; 1.2 Heading gets report section titles, which Title loses; 1.3 spacing L loses "→ note".
  - 4.7: no note; sections have no frame; the loading text becomes the [Loading indicator](#2-components) with the previous content kept as on data tables; the error state; the export button enabled only with data; the Refresh pill.
  - 6.1 and 6.2: the notes removed.
  - 8 Roadmap: "Report page pattern" lists sections, the report page, and the Refresh pill; "Expenses report" gets the summary table with a Total row and a sticky first column; "Report export" notes that an exported PNG must tell the currency and the year.

## Boundaries

- [src/README.md](../../src/README.md): `components/reports` knows nothing of the app and gets everything in props, so `useReport`, which reaches `window.api`, lives in `pages/reports`. `components/reports` is built from `components/base` (`Button`, `EmptyState`, `Spinner`, `useLoadingIndicator`).
- Colors only through role classes; text styles only through `font-*`.
- Every new component and state is in the gallery in the same commit.
