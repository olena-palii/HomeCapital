# Design: Stock Price Symbol Change and Late History

Status: Approved (2026-12-03)

## Problem

A stock whose ticker resolves at the prices source to another security gets closes that start years after its first
investment: the stock shows Synced while the reports value it at 0 for those years. Setting the right sync symbol
afterwards changes nothing, because the asked days are remembered and stored prices are never replaced, so the only
way out is to delete the prices by hand.

## Public interface

### `StockService` (`electron/services/stocks.ts`)

```ts
class StockService {
  /**
   * Registers a listener called after an update changed the symbol the prices source knows a stock by:
   * the sync symbol, or the ticker of a stock without one.
   */
  onSymbolChanged(listener: (stockId: number) => void): void;
}
```

- The source symbol of a stock is `sync_symbol ?? ticker`. `update` calls the listeners only when this value changed:
  a new ticker on a stock with a sync symbol is not a change.
- As before, such an update also clears the `unverified` mark.

### `StockPriceService` (`electron/services/stock-prices.ts`)

No new method. The service subscribes to `onSymbolChanged` in its constructor.

```ts
/** Days the first close of a stock may follow the day it is used for: weekends and exchange holidays. */
export const FIRST_CLOSE_REACH_DAYS = 10;
```

Rules:

- When the source symbol of a stock changes, the prices of the stock with `origin = 'fetched'` are deleted and its
  asked days are forgotten. Prices with any other origin (`manual`, `imported`, `preloaded`) are kept. The price
  listeners are told about the deleted prices, as for any delete.
- A sync then starts in the background, as after a write of investments (`syncIfNeeded`). It asks the source for every
  day from the earliest investment to yesterday under the new symbol, and stores the closes of the days without a
  price. A kept price is not replaced.
- A fetch that was running under the old symbol when the symbol changed stores nothing and marks no days as asked; the
  same sync fetches the stock again under the new symbol. When that fetch fails, the stock is not marked unverified
  and is not listed as failed.
- The trading currency of the stock is kept. It is set only for a stock that has none.
- `syncStatus`, the first that applies for a stock with investments:

| Status       | When                                                                                   |
| ------------ | -------------------------------------------------------------------------------------- |
| `unverified` | The source does not know its symbol                                                    |
| `missing`    | It has no price, or its first price is more than 10 days after its earliest investment |
| `synced`     | The source was asked for every day from its earliest investment to yesterday           |
| `outdated`   | Otherwise                                                                              |

`StockPriceStatus` and `StockPriceSyncStatus` do not change.

### `PortfolioValuationService` (`electron/services/portfolio-valuation.ts`)

No interface change. The close of a stock on a day is the last stored close up to that day; when there is none, the
first stored close after it, if that close is at most `FIRST_CLOSE_REACH_DAYS` days later; otherwise the stock has no
price on that day (`missing_price`, as today). `price_date` is the date of the close used.

### `Coverage` (`electron/services/core/coverage.ts`)

```ts
class Coverage<K> {
  /** Removes every range of an owner, so a sync asks for all its days again. */
  clear(owner: K): void;
}
```

### Renderer

The tooltip of the Missing status on the Stocks page (`src/pages/StocksPage.tsx`):

```
No prices, or none for the first investments.
Sync, set the sync symbol, or add prices by hand.
```

`SyncBadge` does not change.

## Data model

No change.

## Module shape

- `electron/services/stocks.ts` - `onSymbolChanged` and the call in `update`.
- `electron/services/stock-prices.ts` - the reset on a symbol change, the status rule, the guard of a running fetch,
  `FIRST_CLOSE_REACH_DAYS`.
- `electron/services/core/coverage.ts` - `clear`.
- `electron/services/portfolio-valuation.ts` - the later close in `closeOn`.
- `src/pages/StocksPage.tsx` - the tooltip.

No new domain.

## Architecture map

None.

## Boundaries

- `StockService` never knows its listeners (`electron/README.md`: a service subscribes in its constructor, as
  `ConvertedService` does to rates), so `createServices` gets no new wiring.
- `origin` stays set only by the system; the reset reads it to tell fetched prices from the user's.
- `PortfolioValuationService` still only reads; the reach is a constant of `stock-prices.ts`, shared by the status and
  the valuation so both agree on which stock lacks a price.
- `services/core` imports no domain service: `Coverage.clear` knows nothing about stocks.
