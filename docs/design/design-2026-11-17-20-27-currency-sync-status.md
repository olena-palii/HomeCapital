# Design: Currency sync status

Status: Approved (2026-11-17)

## Problem

The Currencies page shows a status for every currency that needs rates, the header shows a combined sync indicator, and the currency selector disables default currencies without rates yet ([user-interface.md 3.2](user-interface.md#32-header), [5.3](user-interface.md#53-currencies)). The backend reports only whether each default currency is complete since the history start, never syncs non-default currencies of records, does not download a new default currency's rates, and does not announce syncs.

## Public interface

### `RateService.syncStatus` (`electron/services/rates.ts`)

```ts
export type CurrencySyncStatus = 'synced' | 'outdated' | 'missing';

export type SyncStatus = {
  /** True while any rates are being downloaded. */
  syncing: boolean;
  /** Every currency of the catalog: default currencies by priority, then the others by code. */
  currencies: {
    code: string;
    /** null for a non-default currency without records. */
    status: CurrencySyncStatus | null;
    /** True while rates of this currency are being downloaded. */
    syncing: boolean;
    /** Default currencies only: true when no rate to any other default currency is stored, in either direction. */
    noRates?: boolean;
  }[];
};

syncStatus(): SyncStatus;
```

**Period.** From the earlier of `RATES_HISTORY_START` and the earliest record date of any records source, to yesterday.

**Default currency `X`.** For every other default currency `Y`, the pair `X → Y`:

- `synced`: every pair has a rate for every day of the period.
- `missing`: some pair has no rate on any date, in either direction.
- `outdated`: otherwise (every pair has rates, some days are missing).

**Non-default currency `X` with records.** From the converted amounts of its records into the current default currencies:

- `synced`: every amount is `exact`.
- `missing`: some amount is `cross` or `missing` (a needed pair has no rate at all).
- `outdated`: otherwise (some amounts are `nearest`).

**Syncing.** A currency is `syncing` from the start to the end of a download that fetches its rates: `syncAll` marks both currencies of every pair it will fetch, `ensure` the currencies it will fetch.

```ts
rates.syncStatus();
// { syncing: false, currencies: [
//   { code: 'EUR', status: 'synced', syncing: false, noRates: false },
//   { code: 'GBP', status: null, syncing: false },
//   { code: 'PLN', status: 'outdated', syncing: false }, ... ] }
```

`lastSyncDate` and `synced` are gone.

### Records sources

```ts
/** Records whose amounts are kept converted into the default currencies. `ConvertedService` implements it. */
export interface RecordsSource {
  /** Earliest record date; null when there are no records. */
  earliestDate(): string | null;
  /** How each original currency's amounts into the current default currencies were found, each pair once. */
  rateMatches(): { currency: string; match: RateMatch }[];
  /** Conversions into the current default currencies without the rate of their date. */
  lackingRates(): RateChange[];
}

rates.addRecordsSource(source: RecordsSource): void;
```

`createServices` adds every convertible service (today `expenses`).

### `syncAll`

- Fetches every incomplete default pair over the period (not only from `RATES_HISTORY_START`).
- Then fetches the rates every records source lacks, as `ensure` does: non-default currencies against every default currency, for the range of the dates that need them.
- `createServices` subscribes `rates.syncAll()` to `currencies.onDefaultAdded`, so a new default currency's rates download in the background.

### Events

```ts
// electron/ipc/contract.ts
export const SYNC_CHANGED = 'sync-changed';
// Api
onSyncChanged(cb: () => void): () => void;
```

`RateService.onSyncChanged(listener)` is called whenever the set of syncing currencies changes (a download starts or ends); `forwardEvents` sends `SYNC_CHANGED`, and the renderer reads `syncStatus()` again.

## Data model

No changes.

## Module shape

- `electron/services/rates.ts`: `syncStatus`, `syncAll`, `ensure`, `addRecordsSource`, `onSyncChanged`.
- `electron/services/core/converted.ts`: `ConvertedService` implements `RecordsSource`.
- `electron/services/services.ts`: adds the records sources and subscribes `syncAll` to `onDefaultAdded`.
- `electron/ipc/contract.ts`, `electron/ipc/events.ts`, `electron/preload.ts`: `SYNC_CHANGED` and `onSyncChanged`.

No new domain.

## Boundaries

- [electron/README.md](../../electron/README.md): `CurrencyService` and `RateService` never know their listeners, and services are wired only in `createServices`. Every convertible table is added to `RateService` as a records source there, like it is passed to `YearService`, so a new convertible domain changes no other service.
- Docs: [docs/rates.md](../rates.md) "Sync rates" (statuses, period, non-default currencies, syncing, background download of a new default currency; the last synced date removed); the roadmap item in [user-interface.md](user-interface.md) is checked.
