# Plan: Rate sync coverage

Status: Approved (2026-11-22)

## Reference

[design-2026-11-22-02-34-rate-sync-coverage.md](../design/design-2026-11-22-02-34-rate-sync-coverage.md)

## Behaviors to test

Tracer through `RateService`, `tests/unit/rates/rates.sync-coverage.test.ts`, with `FakeRatesClient` and the clock of `SYNC_NOW`:

1. a default currency whose pairs the source answers on working days only is synced after `syncAll`, and a second `syncAll` the same day sends no request.

Default pairs:

2. a pair the source answered without any rate stays missing, and the next `syncAll` neither fetches it nor marks its currencies as syncing.
3. the next day, `syncAll` asks a covered pair only for the last 3 covered days and yesterday.
4. a failed fetch leaves the pair outdated, and the next `syncAll` asks for the same range again.
5. a pair without coverage whose rates have no gap from the period start up to a day is asked only from that day, less the overlap, and is synced afterwards.
6. a pair whose rates have a gap and no coverage is asked once from the end of its rates without a gap from the start, less the overlap, or for the whole period when the start day has no rate.
7. a record before the period start makes `syncAll` ask covered pairs only for the days before their coverage, up to the overlap of the trail.
8. a pair with a rate for every day of the period is synced without any request and without coverage (as today).
9. deleting a rate of a covered pair, whatever its origin, makes the pair outdated and the next `syncAll` ask again for the range that held it.
10. the 1-hour wait after a fetch that left gaps is gone: the existing test `syncAll waits 1 hour before refetching a pair that came back with gaps` is replaced by behavior 1.

Non-default currencies:

11. a record on a day without a rate (a Saturday of a working-day currency) is synced after `syncAll` stores the last rate before it, and no request is sent again.
12. a record converted with the rate of another date that was not asked for yet keeps its currency outdated until a sync asks for its day.
13. a covered day with a `missing` or `cross` conversion keeps its currency missing, and the next `syncAll` sends no request for it.
14. `fetchLacking` sends one request per pair `code → default` and per range; a failed pair does not stop the others, and only the pairs that succeeded are covered.
15. a new default currency gets a request for every day of the records, while the default currencies already covered are asked only for their new days.

Client, `tests/unit/clients/frankfurter.test.ts`:

16. `FrankfurterClient` keeps the latest row before `from` per pair, with its own date, and still drops older rows, rows after `to`, and rows of other pairs. The test `drops rows dated outside the requested range` changes to match.
17. a row before `from` is stored but does not cover its day: a record on that day still makes a sync ask for it.

Contract, `tests/contract/frankfurter.test.ts`:

18. a request for a Saturday of ANG → USD returns one row dated the Friday before.

Docs in the same commit: `docs/rates.md` Sync rates rules as in the design's Specification, and the changelog (Fixed: currencies with working-day rates no longer stay outdated; syncs download only new days).

## Out of scope

- Coverage from `getRate`'s one-day fetch (`fetchDay`); its `day:` wait stays.
- Showing coverage anywhere in the UI, exporting or importing it.
- Merging nearby ranges of a pair into one request.
- Asking the source again for covered days on an explicit Sync rates.
