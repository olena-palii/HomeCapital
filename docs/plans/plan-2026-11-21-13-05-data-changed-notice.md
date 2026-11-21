# Plan: Data changed notice

Status: Approved (2026-11-21)

## Reference

[design-2026-11-21-13-05-data-changed-notice.md](../design/design-2026-11-21-13-05-data-changed-notice.md)

## Behaviors to test

Tracer through `CategoriesPage`, `tests/component/pages/CategoriesPage.test.tsx`, with `installFakeApi().emitDataChanged`:

1. after `data-changed`, the page shows the status "Exchange rates were updated" and keeps its rows without a new `categories.list` request.
2. Refresh asks `categories.list` again with the same request and the pill goes away.

`useDataChanged`, `tests/component/pages/useDataChanged.test.tsx`, through a harness component:

3. is not stale before any event.
4. many events in a row make it stale once and render nothing else.
5. `clear()` makes it not stale; a later event makes it stale again.
6. a change of a value in `deps` makes it not stale; a render with the same values keeps it stale.
7. after unmount, an event reaches no listener.

`RefreshPill`, `tests/component/base/RefreshPill.test.tsx`:

8. is a status with the text "Exchange rates were updated" and a Refresh button that calls `onRefresh`.
9. has the look of the spec: `primary` background, `on-primary` text, full radius, large shadow; the Refresh button has an `on-primary` border, `primary-hover` on hover, and a pointer cursor.
10. stays on the bottom padding of a scrolling area while it scrolls, sits at the bottom of a page shorter than the area, stands 16px under the content at the end of the page, and lets clicks through the room around it.

Data page, through `CategoriesPage`:

11. a search, a filter, the sort, another page, and rows per page each hide the pill.
12. a write (Add) hides the pill.
13. Refresh keeps the search, filters, sort, page, and the selection.
14. a page opened after `data-changed` shows no pill.

Gallery, `tests/component/gallery.test.tsx`:

15. the Base tab shows the refresh pill in a scrolling area.

Docs, no tests: 2 Components row, 4.9 Exchange Rates Updated with links from 4.1 and 4.7, the Sync Rates sentence, Release 3.1 in the roadmap, Release 5 without "reload of data pages after a sync", `src/README.md` lists `useDataChanged` under `pages/`, changelog `0.12.0`.

## Out of scope

- Report and comparison pages: Release 6 switches `useReport` and `ReportPage` to `useDataChanged` and `RefreshPill` after it merges `main`.
- The year and currency of data pages: they come with Release 4, through the request.
- Reloading a page without a user action.
