# Design: Rate sync coverage

Status: Approved (2026-11-22)

## Problem

A pair counts as complete only when it has a rate for every calendar day, but some sources publish rates on working days only (ANG, for example). Such pairs stay "Outdated rates" forever, and every sync downloads their whole history again. Even a pair that only lacks yesterday is downloaded again from the history start. The app should remember which days the source was already asked for, and ask only for the rest.

## Public interface

No change to the IPC contract or the renderer. `rates.syncStatus` and `rates.syncAll` keep their signatures; what changes is when a pair is complete and what a sync asks the source for.

### Sync flow

```mermaid
flowchart TD
  subgraph triggers ["Triggers"]
    direction LR
    t1(["App start"])
    t2(["Sync rates"])
    t3(["New default currency"])
    t4(["Record without a rate"])
  end

  triggers --> sync["syncAll → runSync<br/>one at a time; concurrent callers share the run"]

  subgraph passes ["What to sync (missing ranges + 3-day trail overlap)"]
    direction LR
    p1["1. Default pairs: pairsToSync<br/>incomplete & missing() not empty"]
    p2["2. Non-default currencies: fetchLacking<br/>uncovered lackingRates(), per pair"]
    p1 -->|"then"| p2
  end

  sync --> passes
  passes -->|"per missing range"| fetch["fetchRates(from, [to], range)<br/>keeps latest row before range.from if needed"]

  fetch --> decision{"Request<br/>succeeds?"}
  decision -->|"Yes (even 0 rows)"| ok["storeFetched (insertNew)<br/>+ coverage.add(range)"]
  decision -->|"No / offline"| fail["Record failed pair<br/>coverage unchanged"]

  subgraph store ["Database"]
    direction LR
    ratesDb[("rates<br/>stored daily rates")]
    syncsDb[("rate_syncs<br/>merged coverage ranges")]
  end

  ok --> ratesDb
  ok --> syncsDb

  del(["Delete any rate<br/>afterDelete"]) -->|"coverage.forget(date)"| syncsDb

  ratesDb --> status["syncStatus<br/>synced · outdated · missing"]
  syncsDb --> status

  classDef trigger fill:#f3f4f6,stroke:#d1d5db,color:#374151
  classDef process fill:#ffffff,stroke:#9ca3af,color:#111827
  classDef network fill:#eff6ff,stroke:#2563eb,color:#1e3a8a
  classDef ok fill:#dcfce7,stroke:#16a34a,color:#15803d
  classDef fail fill:#fee2e2,stroke:#dc2626,color:#991b1b
  classDef db fill:#fef3c7,stroke:#d97706,color:#78350f
  classDef status fill:#1f2937,stroke:#1f2937,color:#ffffff

  class t1,t2,t3,t4,del trigger
  class sync,p1,p2,decision process
  class fetch network
  class ok ok
  class fail fail
  class ratesDb,syncsDb db
  class status status

  style triggers fill:#f9fafb,stroke:#e5e7eb,color:#6b7280
  style passes fill:#f9fafb,stroke:#e5e7eb,color:#6b7280
  style store fill:#f9fafb,stroke:#e5e7eb,color:#6b7280
```

### Coverage

The coverage of a directed pair is the set of days for which the source answered a request for that pair, with or without rates. It is kept in the table `rate_syncs` as ranges, one row per range; ranges of a pair that touch or overlap are merged.

- A `fetchRates` that succeeds adds its range to the coverage of every pair it asked for, even when it returned no rows. A fetch that fails changes nothing. Coverage is never written from imported, seeded, or manual rates, nor by `getRate`'s one-day fetch.
- Deleting a rate, whatever its origin, removes the coverage range of its pair that holds the rate's date, so the next sync asks for that range again.

`RateCoverage` (`electron/services/rate-coverage.ts`), used by `RateService` only:

```ts
export class RateCoverage {
  constructor(repository: Repository<RateSyncDto, RateSyncInsert>);
  /** Whether the source was asked for every day from `from` to `to`. */
  covers(base: string, quote: string, from: string, to: string): boolean;
  /**
   * Ranges from `from` to `to` that the source was not asked for. A range that follows covered days starts with the
   * last `TRAIL_OVERLAP_DAYS` of them, but not before `from`; ranges that then touch or overlap are merged.
   */
  missing(base: string, quote: string, from: string, to: string): { from: string; to: string }[];
  /** Adds a fetched range to the coverage of each pair `base → quote`. */
  add(base: string, quotes: string[], from: string, to: string): void;
  /** Removes the range of a pair that holds `date`. */
  forget(base: string, quote: string, date: string): void;
}
```

- `TRAIL_OVERLAP_DAYS = 3`: the last 3 asked days, `synced_to - 2` to `synced_to`, are asked for again with the new days, so a rate the source published late is still stored.

### `RatesClient` (`electron/services/clients/rates/client.ts`)

```ts
/**
 * Rates of `base` into each of `quotes` for every day from `from` to `to` the source has a rate for. When `from` has
 * no rate, a pair may also get one row dated before `from`: the last rate the source knows before it.
 */
fetchRates(base: string, quotes: string[], from: string, to: string): Promise<FetchedRate[]>;
```

- `FrankfurterClient` keeps, of the rows Frankfurter returns dated before `from`, the latest one per pair, with its own date, instead of dropping them. Rows of other pairs and rows after `to` are still dropped.
- So the first record of a currency on a day without a rate (a Saturday of a currency with working-day rates only) gets the last rate before it, as `nearest`, and its day is in the coverage, so its currency is synced.
- A row dated before `from` is stored like any fetched rate, but adds no coverage: the coverage of a fetch is `from` to `to` only.

### Default pairs

- A directed default pair is complete when it has a rate for every day of the period (as today), or when it has any rate in either direction and its coverage includes the whole period.
- `defaultStatus` uses this rule; synced, outdated, and missing are otherwise unchanged. A pair the source does not know has no rate, so it stays missing.
- `pairsToSync` lists the pairs that are not complete and for which `missing(from, to, start, yesterday)` is not empty, so a covered pair without rates is neither fetched nor marked as syncing.
- `runSync` fetches, for each listed pair, only the ranges to fetch, and adds each range that succeeds to the coverage. Without coverage, the days the pair already has without a gap from the period start (a seeded or imported history) are not asked for: the range starts after the last of them, less the overlap, and on success the coverage gets the whole period.
- The 1-hour wait after a successful fetch that left a pair incomplete (`sync:` keys of `missingUntil`) is removed: the coverage replaces it.

### Non-default currencies

- `RecordsSource.lackingRates()` returns the match of each conversion too:

  ```ts
  lackingRates(): (RateChange & { match: Exclude<RateMatch, 'exact'> })[];
  ```

- `syncStatus` takes from `rateMatches()` only which currencies have conversions; their status comes from `lackingRates()`. A `nearest` conversion whose day (its date, at most yesterday) is in the coverage of `from → to` counts as exact. Then the status is `missing` with a `cross` or `missing` conversion, `outdated` with a `nearest` one left, and otherwise `synced`.
- `fetchLacking` skips conversions whose day is in the coverage, whatever their match: the source was already asked and answered, as for default pairs. For the rest, it fetches per pair `code → default`, one request per range of `missing(code, default, earliest, latest)` over the earliest and latest of that pair's days, as `runSync` does for default pairs. Each range that succeeds is added to the coverage of its pair; a failed pair leaves the others as they are.
- The `range:` keys of `missingUntil` are removed. The `day:` keys of `getRate`'s one-day fetch stay.

### Specification (`docs/rates.md`)

- Sync rates: a pair is complete when it has a rate for every day, or when it has any rate in either direction and the source was asked for every day of the period.
- A sync asks only for the days the source was not asked for yet, plus the last 3 asked days; a pair's days stored without a gap from the period start are not asked for.
- A non-default currency is not up to date only when a record uses the rate of another date that the source was not asked for yet.
- A sync stores the last rate the source knows before the first asked day when that day has no rate.
- Deleting a rate makes the next sync ask again for the days around it.
- The rule "A pair that is still incomplete after a successful fetch is not fetched again for 1 hour" is removed.

## Data model

New table `rate_syncs`, defined with `baseTable` (`origin = 'fetched'`):

| column          | type | notes                                         |
| --------------- | ---- | --------------------------------------------- |
| `from_currency` | TEXT | not null, references `currencies.code`        |
| `to_currency`   | TEXT | not null, references `currencies.code`        |
| `synced_from`   | TEXT | not null, `YYYY-MM-DD`, first day of a range  |
| `synced_to`     | TEXT | not null, `YYYY-MM-DD`, last day of the range |

Unique `(from_currency, to_currency, synced_from)`. Migration `0008_rate_syncs.sql`, generated by `npm run db:generate`, creates the table empty. An existing database has no coverage, so its first sync asks again, once, for the days after each pair's gapless history, and for the whole period of pairs with gaps.

## Module shape

- `electron/db/schema/rateSyncs.ts`: the table, re-exported from the schema barrel.
- `electron/services/rate-coverage.ts`: `RateCoverage`, not exported from the services barrel.
- `electron/services/rates.ts`: `RateService` takes the `rate_syncs` repository and uses `RateCoverage` in `syncStatus`, `pairsToSync`, `runSync`, `fetchLacking`, and `afterDelete`.
- `electron/services/core/converted.ts`: `lackingRates` returns the match.
- `electron/services/clients/rates/client.ts`, `frankfurter.ts`: the row before `from`.
- Builders of `RateService`: `electron/services/services.ts`, `scripts/generate-rates-seed.ts`, `tests/unit/rates/helpers.ts`.
- No new domain: `rate_syncs` belongs to rates, has no service, no IPC method, no seed, and no export.

## Boundaries

- `electron/README.md`: Drizzle only in `db/`; `RateCoverage` reads and writes through a `Repository`, never SQL. `origin` is set by the system.
- Every fetch still goes through `RatesClient`; tests use `FakeRatesClient`, and check coverage only through `syncStatus` and the requests the fake client receives, never through `rate_syncs`.
- `FakeRatesClient` returns the last rate before `from` like Frankfurter does. The contract test of `FrankfurterClient` (`tests/contract/`) checks that a request for a Saturday of ANG → USD returns one row dated the Friday before.
