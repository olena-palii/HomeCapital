# Plan: Report page pattern

Status: Approved (2026-11-21)

## Reference

[design-2026-11-21-03-53-report-page-pattern.md](../design/design-2026-11-21-03-53-report-page-pattern.md)

## Behaviors to test

Tracer through `ReportSection`, `tests/component/reports/ReportSection.test.tsx`:

1. a ready section shows its title and the content made from its data.
2. the title is Heading `text`; the content starts 16px under the title row; the section has no border.
3. with `exportAs` the title row has a Secondary "Export PNG" or "Export CSV" button with a `Download` icon at its right; clicking it calls `onExport`; without `exportAs` there is no button.
4. an empty section shows `EmptyState` with its text, `minHeight` high, and its export button is disabled.
5. a failed section shows the `danger` `CircleAlert` and "Could not load the report", `minHeight` high, and its export button is disabled.
6. on the first load the area is `minHeight` high and empty; a spinner shows in its middle only after 300 ms.
7. on a reload the previous content stays; after 300 ms it fades to 50%, ignores the pointer, and a spinner shows over it; the export button is disabled.
8. a spinner, once shown, stays at least 400 ms after the data arrives.

`ReportPage`, `tests/component/reports/ReportPage.test.tsx`:

9. shows its title in Title `text` and its sections under it, 32px apart.
10. without `stale` there is no pill.
11. with `stale` a pill "Exchange rates were updated" with a Refresh button shows; clicking Refresh calls `onRefresh`; the pill has `role="status"` and no close button.
12. the pill is a `primary` full-radius box with `on-primary` text and a large shadow.
13. in a working area that scrolls, the pill stays 24px above its bottom edge, centered, wherever the page is scrolled, and the column is as tall as without it.

`useReport`, `tests/component/pages/reports/useReport.test.tsx` (`renderHook`, `installFakeApi`):

14. every loader is `loading` at first, then `ready` with the data of its call.
15. a call whose data `isEmpty` is `empty`.
16. a call answering `{ ok: false }` is `error`; a rejected call is `error`.
17. a change of `deps` loads every call again, and each is `loading` with `previous` set to the data shown before.
18. a call that was `empty` or `error` reloads without `previous`.
19. when `deps` change twice quickly, only the answer to the latest load is shown, even when the earlier one arrives later.
20. a new `loaders` object with the same `deps` loads nothing.
21. `onDataChanged` sets `stale` and loads nothing; several events are one `stale`.
22. `refresh()` loads every call again and clears `stale`.
23. a change of `deps` clears `stale`.
24. after unmount `onDataChanged` is unsubscribed, and an answer that arrives later changes nothing.

Gallery, `tests/component/gallery.test.tsx`:

25. the Reports tab shows the report section in each state (ready, first load, reload, empty, error, no export button), a report page with two sections, and a report page with the Refresh pill.

## Out of scope

- What the export buttons save: Report export.
- The Expenses report page, its summary table with the Total row and the sticky first column, `ReportScope`, and the report branch of `App`: Expenses report.
- Reloading data pages after `onDataChanged`.
