# Plan: Sync status and Sync rates

Status: Approved (2026-11-21)

## Reference

[design-2026-11-21-14-39-sync-status-and-sync-rates.md](../design/design-2026-11-21-14-39-sync-status-and-sync-rates.md)

## Behaviors to test

Tracer through `CurrenciesPage`, `tests/component/pages/CurrenciesPage.test.tsx`, with `sync` passed as a prop:

1. a currency with status `synced` shows the badge "Synced rates" in its Status cell, the last column.

Status column:

2. `outdated` shows "Outdated rates" and `missing` shows "Missing rates", in the colors of their statuses.
3. the tooltip of each status has the lines of 5.3: "All rates are up to date."; "Some rates are not up to date." and "Older rates are used for conversion."; "At least one currency pair has no rates and cannot be converted.".
4. the cell is empty for `status: null`, for a code not in `sync.currencies`, and for every row while `sync` is `undefined`.
5. a syncing currency shows "Syncing..." with a turning icon and the tooltip "Syncing exchange rates...", in the color of its status.
6. the cell with `status: null` stays empty while the currency is syncing.
7. a sync that ends within 400 ms still shows "Syncing..." for 400 ms, then the status.
8. a new `sync` prop changes the statuses without loading the table again.
9. the Status column keeps its width when the statuses change and when its cells are empty.
10. the Status header is not sortable, the search does not match status texts, and the Columns dropdown can hide the column.

Sync rates:

11. the toolbar shows the enabled success button "Sync rates" on the right.
12. a click calls `rates.syncAll` once; the button is disabled with "Syncing..." and a turning icon at once, before any new `sync`.
13. the button stays "Syncing..." while `sync.syncing` is true after `syncAll` settles, and is "Sync rates" again when it is false.
14. the page opened with `sync.syncing: true` shows the disabled turning "Syncing..." from the start.
15. a sync shorter than 400 ms still shows "Syncing..." for 400 ms.
16. when `syncAll` returns failed pairs or rejects, no dialog opens and the button is "Sync rates" again.
17. the page shows no refresh pill after `data-changed`.

Header, `tests/component/layout/App.test.tsx`:

18. Currencies shows the statuses of the header's sync status, and follows `onSyncChanged`: a currency that starts syncing turns in the header and in its row.

Components, `tests/component/base/Button.test.tsx`, `tests/component/gallery.test.tsx`:

19. `Button` with `spinning` turns its icon; without it, the icon does not turn.
20. the gallery shows the spinning success button, and the currencies table example with a Status column.

Docs in the same commit: the `user-interface.md` changes of the design (5.3 Sync Rates and Sync Status of a Currency, no refresh pill on Currencies, 2.3 alert dialog list), and the roadmap item text without "Sync Failed dialog", its box ticked.

## Out of scope

- Backend changes: `rates.syncStatus`, `rates.syncAll`, and `onSyncChanged` stay as they are.
- A dialog or message for a failed sync.
- Reloading data pages after a sync (Release 3.1, Data Changed Notice).
- Sorting or filtering by status.
