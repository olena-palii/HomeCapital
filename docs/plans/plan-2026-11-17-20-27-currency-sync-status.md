# Plan: Currency sync status

Status: Approved (2026-11-17)

## Reference

[design-2026-11-17-20-27-currency-sync-status.md](../design/design-2026-11-17-20-27-currency-sync-status.md)

## Behaviors to test

Services from `createServices(memoryDb(), fakeClient, now)` through `newExpenseServices` with `SYNC_NOW` (history 2021-01-01..2021-01-10), so records sources are wired as in the app. The existing `lastSyncDate` / `synced` tests in `tests/unit/rates/rates.sync-status.test.ts` are rewritten to the new statuses.

Shape (`rates.sync-status.test.ts`):

1. syncStatus lists every catalog currency, not syncing, with a null status for non-default currencies without records (tracer).

Default currencies:

2. a default currency is `synced` when every pair to the other defaults has a rate for every day of the period.
3. a default currency is `outdated` when every pair has rates but a day is missing (a hole, a late start, or no rate for yesterday).
4. a default currency is `missing` when one pair has no rate in either direction; an inverse-only pair is not `missing`.
5. the period starts at the earliest record when it is before the history start.
6. the status follows the clock on every call.
7. `noRates` is true for a default currency without any rate to another default currency, false once one is stored in either direction.

Non-default currencies with records:

8. a non-default currency whose records convert `exact` into every default is `synced`.
9. one with a `nearest` conversion is `outdated`.
10. one with a `cross` or `missing` conversion is `missing`.
11. conversions into a currency that is no longer default do not count.

Sync (`rates.sync-all.test.ts`):

12. syncAll fetches the default pairs from the earliest record when it is before the history start.
13. syncAll also fetches the rates records in non-default currencies lack, against every default currency, for the range of their dates.
14. a currency becoming default starts a sync in the background that fetches its pairs.

Syncing state and events:

15. while syncAll runs, the currencies of the pairs it fetches and the overall status are `syncing`; afterwards none are.
16. while ensure runs after a write, the non-default currency it fetches is `syncing`.
17. onSyncChanged is called when a download starts and when it ends.
18. `sync-changed` is sent to the renderer when a sync starts and ends (`tests/unit/ipc/events.test.ts`), and `onSyncChanged` is exposed by the preload API.

## Also in this commit

- Docs: `docs/rates.md` "Sync rates" rewritten for the statuses; the roadmap item in `docs/design/user-interface.md` checked.

## Out of scope

- The Currencies page, sync indicator, and currency selector in the interface: Releases 2 and 5.
