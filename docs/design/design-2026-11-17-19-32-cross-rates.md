# Design: Cross rates

Status: Approved (2026-11-17)

## Problem

An amount in a pair without any stored rate stays unconverted until the direct rate is downloaded, even when both currencies have rates to another default currency (UAH → USD and USD → CZK are stored, UAH → CZK is not). Such amounts can be converted through that currency instead.

## Public interface

### Rate lookup (`electron/services/rates.ts`, `electron/services/core/converter.ts`)

```ts
/** Rate of one conversion and how it was found. */
export type StoredRate = { rate: number; match: 'exact' | 'nearest' | 'cross' };
```

`RateService.storedRate(from, to, date)` and the bulk `RateTable` follow the same order:

1. The same currency on both sides: rate 1, `exact`.
2. The rate of the date, direct then inverse: `exact`.
3. The rate of the closest date, earlier first, direct on a tie: `nearest`.
4. Only when the pair has no rate on any date, in either direction: a cross rate through another default currency. The candidates are the default currencies in default order, without `from` and `to`. The first candidate `via` for which both `from → via` and `via → to` are found by steps 2–3 is used: `rate = rate(from, via) × rate(via, to)`, `cross`.
5. Otherwise `null`.

```ts
// defaults EUR, USD, UAH, CZK; stored UAH→USD 0.025 and CZK→USD 0.043 on 2026-03-10, nothing for UAH/CZK
rates.storedRate('UAH', 'CZK', '2026-03-10'); // { rate: 0.025 * (1 / 0.043), match: 'cross' }
rates.storedRate('UAH', 'USD', '2026-03-10'); // { rate: 0.025, match: 'exact' }
```

`getRate` is unchanged.

### Converted amounts

- `rate_match` gains `cross`: `RATE_MATCHES = ['exact', 'nearest', 'cross', 'missing']`. A `cross` amount is converted: it counts in totals and reports like `nearest`, and only `missing` amounts count as unconverted.
- `Converter.refresh` reports `cross` rows as lacking, like `nearest`, so `RateService.ensure` downloads the direct rate in the background.
- `Converter.onRatesChanged` also rewrites every `cross` and `missing` row, whatever pair changed: a rate of another pair can make a `missing` row `cross`, or change a `cross` amount.
- A change of the default currencies (one added, removed, or moved) rewrites every `cross` and `missing` row too, since the candidates and their order change. `CurrencyService` gets `onDefaultsChanged(listener: () => void)`, called after `favorite`, `unfavorite`, `moveUp`, and `moveDown` change something; `ConvertedService` subscribes to it in its constructor, like `onDefaultAdded`.

## Data model

`<source>_converted.rate_match` is a text enum without a check constraint, so the new value needs no migration; `npm run db:generate` must report no changes.

## Module shape

- `electron/db/schema/baseConverted.ts`: `RATE_MATCHES`.
- `electron/services/rates.ts`: `storedRate`, `storedRates`, `RateTable` (gets the default codes).
- `electron/services/core/converter.ts`: `StoredRate`, `convert`, `onRatesChanged`, `onDefaultsChanged`.
- `electron/services/core/converted.ts`: subscribes to `onDefaultsChanged`.
- `electron/services/currencies.ts`: `onDefaultsChanged`.

No new domain. The IPC contract is unchanged.

## Boundaries

- [electron/README.md](../../electron/README.md): `CurrencyService` and `RateService` never know their listeners; `ConvertedService` subscribes in its constructor, so a new convertible domain changes no other service. `<source>_converted` rows are written only by `Converter`.
- Docs: [docs/rates.md](../rates.md) stored-rate rules gain the cross rate; [docs/expenses.md](../expenses.md) "Shared concept: converted amount" gains the `cross` mark and when it is used; the roadmap item in [user-interface.md](user-interface.md) is checked.
