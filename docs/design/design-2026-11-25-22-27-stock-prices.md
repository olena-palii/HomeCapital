# Design: Stock Prices

Status: Approved (2026-11-25)

## Problem

The app records what was bought and sold but not what a stock is worth on a day, so holdings cannot be valued later.
The daily closing price of every stock the user invested in has to be stored on the user's machine, filled in from an
online source and usable offline.

## Public interface

### `StockPriceService` (`electron/services/stock-prices.ts`)

The record service of a table without converted amounts (`get`, `list`, `create`, `update`, `delete`, `batchDelete`,
`export`, `import`), as `RateService` is, plus the sync.

```ts
type StockPriceDto = {
  id: number;
  stock_id: number;
  date: string;
  /** The close of the day in the trading currency of the stock. */
  close: number;
  origin: 'manual' | 'fetched' | 'imported';
  /* ... */
};
/** A row of the list. */
type StockPriceListRow = StockPriceDto & { stock: string; currency: string | null };

type StockPriceStatus = 'synced' | 'outdated' | 'missing' | 'unverified';
type StockPriceSyncStatus = {
  /** True while any prices are being downloaded. */
  syncing: boolean;
  /** Every stock; `status` is null for a stock without investments. */
  stocks: { id: number; status: StockPriceStatus | null; syncing: boolean }[];
};
type StockPriceSyncResult = { inserted: number; failed: { stock: string; message: string }[] };

class StockPriceService {
  sync(): Promise<Result<StockPriceSyncResult>>;
  syncStatus(): StockPriceSyncStatus;
  /** Called whenever a download starts or ends. */
  onSyncChanged(listener: () => void): void;
  /** Called after every write or delete of prices, with the stocks and days written. */
  onPricesChanged(listener: (changes: { stock_id: number; date: string }[]) => void): void;
  /** The stocks of the stored prices, for the Stocks filter. */
  options(key: 'stock'): Option[];
}
```

Rules of a price:

- A price is the close of one stock on one day. There is at most one price per stock and day.
- The close is greater than 0 (`Close must be greater than 0`), with up to 6 decimals. The date is a real calendar day
  and not in the future.
- The stock is written by its ticker, as in a dividend; a ticker no stock has adds the stock.
- A price the user adds for a stock and day that already has one replaces the stored price. An import row that
  differs from the stored price of its stock and day replaces it; an equal row is a duplicate.
- `origin` is set by the app: `manual` for a price added or edited by hand, `imported`, `fetched`.
- Bulk update is rejected with `Batch update is not supported`.
- `list` filters by date range, stock, and origin; search looks at the date and the ticker. The default sort is the
  date, newest first, then the ticker.
- Export columns: `date`, `stock`, `close`, `currency`, `origin` (as `Entered`, `Fetched`, `Imported`). Import reads
  `date`, `stock`, `close`.
- Deleting a stock deletes its prices. Prices are not related records of a stock: a stock with prices and no records
  can be deleted.

Rules of the sync:

- Only stocks with investments are fetched. A stock with dividends only, or with no records, is never fetched and has
  no status.
- For such a stock the app needs every day from its earliest investment to yesterday. A sync asks the source for the
  days of that range it was not asked for yet, plus the last 3 asked days, and stores the closes of the days without a
  price. A stored price is never changed by a sync.
- The app remembers which days the source answered for, per stock, also when a day has no close (a weekend). A failed
  request is not remembered. Deleting a price forgets the range that holds its day.
- The first fetched prices set the trading currency of a stock that has none, when the app supports that currency.
- A ticker the source does not know sets the `status` of the stock to `unverified`; later syncs skip it. Changing the
  ticker sets `status` back to `ok`. Offline, throttled, unreachable, and server failures do not change `status`; the
  stock is listed in `failed` and fetched again by the next sync.
- When some stocks fail, the prices of the others are stored.
- `sync` while a sync runs returns the result of the running sync. Stocks that get investments while a sync runs are
  fetched by the same sync; each stock is tried once per sync.
- A sync starts when the app opens (after the sync of the rates), on **Sync prices**, and in the background after a
  write of investments (create, update, bulk update, import) whenever a stock with investments is not `synced` and
  not `unverified`.

Status of a stock with investments, the first that applies:

| Status       | When                                                                         |
| ------------ | ---------------------------------------------------------------------------- |
| `unverified` | `stocks.status` is `unverified`                                              |
| `missing`    | it has no price                                                              |
| `synced`     | the source was asked for every day from its earliest investment to yesterday |
| `outdated`   | otherwise                                                                    |

### `StockPricesClient` (`electron/services/clients/stocks/`)

```ts
type FetchedClose = { date: string; close: number };
interface StockPricesClient {
  /** @throws StockNotFound when the source does not know the ticker; ClientError on any other failure. */
  fetchCloses(ticker: string, from: string, to: string): Promise<{ currency: string; closes: FetchedClose[] }>;
}
```

`YahooClient` implements it with the chart endpoint of Yahoo Finance (`/v8/finance/chart/<ticker>`, daily interval, no
key). Closes are adjusted for splits and not for dividends, are read in the time zone of the exchange, and are rounded
to 6 decimals. Requests go through `httpGet`, so the queue, retries, and cooldowns of
[Online requests](../online-requests.md) apply. The ticker is sent as stored.

### `SyncTracker` (`electron/services/core/sync-tracker.ts`)

What a sync shares, whatever it downloads; `RateService` and `StockPriceService` both use it.

```ts
class SyncTracker<K> {
  /** Runs the work; a call while it runs gets the result of the running work. */
  run<R>(work: () => Promise<R>): Promise<R>;
  /** Marks the keys as being downloaded; a key started twice needs two ends. */
  start(keys: K[]): void;
  end(keys: K[]): void;
  /** Whether the key is being downloaded; without a key, whether any is. */
  isSyncing(key?: K): boolean;
  /** Called whenever the set of keys being downloaded changes. */
  onChanged(listener: () => void): void;
}
```

The key is a currency code for rates and a stock id for prices. The behavior of the rate sync does not change.

### Other services

- `StockService`: a stock has `status` (`ok` or `unverified`), set by the app only. It is not an input of create,
  update, bulk update, or import, and is not exported. Changing the ticker sets it to `ok`.
- `InvestmentService`: gives the earliest investment date of every stock to `StockPriceService`, and tells it after a
  write.
- `TransferService` writes and reads `stock_prices.csv`, after `stocks.csv`. Import and Replace All Data deletes the
  stored prices with their stocks.
- `startServices` runs the sync of the prices after the sync of the rates.

### IPC

- `window.api.stockPrices`: the record methods, `options`, `syncStatus`, `sync`.
- `window.api.onPriceSyncChanged(cb)`: called whenever a price download starts or ends.
- `window.api.onPricesChanged(cb)`: called whenever prices written in the background (by a sync) changed the stored
  prices. It is its own event, apart from `onDataChanged` of the rates.

### Pages

- **Stocks**
  - New column Status after Ccy: the dot status badge of Currencies. Synced (success, "All prices are up to date."),
    Outdated (warning, "Some prices are not up to date."), Missing (danger, "No prices are stored."), Unverified
    (danger, "Yahoo Finance does not know this ticker. Change the ticker or add prices by hand."). Empty for a stock
    without investments. While the prices of the stock are downloaded: a turning `RefreshCw` and "Syncing...". Not
    sortable, not in the dialog, not in import or export.
  - New header button **Sync prices**, before Add: the success button of **Sync rates**, with the same disabled and
    turning state while a sync runs. No dialog opens when it ends; the statuses show the result.
  - The statuses follow `onPriceSyncChanged` and every write of the page.
- **Stock Prices** (replaces the placeholder; depends on the year; no total).
  - Columns: Date, Stock, Close, Ccy (the trading currency of the stock), Source.
  - Filters: Stocks, Source (toggle group `Entered / Fetched / Imported`, multiple choice), as Rates has its own.
  - Add / Edit dialog: Date (yesterday), Stock Ticker Symbol (as for a dividend), Close.
  - No bulk update. Bulk delete, export, and CSV import (Date, Stock, Close required) as on Rates.
  - Header button **Sync prices** before Add, as on Stocks.
  - The table loads again on `onPricesChanged`.
- **Rates**: header button **Sync rates** before Add, the button of Currencies. The table loads again on
  `onDataChanged`, without the refresh pill.
- A table that loads again by itself (Rates, Stock Prices, Stocks) waits while its details panel or a dialog is open,
  and loads once both are closed.
- The sync indicator of the header stays about exchange rates only.

## Data model

`stocks`: new column `status` TEXT not null, default `ok` (`ok` or `unverified`).

New table `stock_prices`:

| column   | type    | notes                                    |
| -------- | ------- | ---------------------------------------- |
| stock_id | INTEGER | not null, `stocks.id`, on delete cascade |
| date     | TEXT    | not null                                 |
| close    | REAL    | not null                                 |

Unique (`stock_id`, `date`). The service adds `stock` (the ticker) and `currency` of the stock to a listed row.

New table `stock_price_syncs`, the days the source answered for, as ranges that neither touch nor overlap:

| column      | type    | notes                                    |
| ----------- | ------- | ---------------------------------------- |
| stock_id    | INTEGER | not null, `stocks.id`, on delete cascade |
| synced_from | TEXT    | not null                                 |
| synced_to   | TEXT    | not null                                 |

Unique (`stock_id`, `synced_from`).

Migration: `0018_stock_prices.sql`.

## Module shape

```
electron/
  db/schema/stockPrices.ts, stockPriceSyncs.ts   # new
  db/schema/stocks.ts, enums.ts                  # status
  services/stock-prices.ts                       # new
  services/core/coverage.ts                      # new: the range arithmetic of RateCoverage, keyed by any owner
  services/rate-coverage.ts                      # uses core/coverage.ts
  services/core/sync-tracker.ts                  # new: the running sync and the keys being downloaded
  services/rates.ts                              # uses core/sync-tracker.ts
  services/clients/stocks/client.ts, yahoo.ts    # new
  services/stocks.ts, investments.ts, transfer.ts, services.ts, ipc/contract.ts, main.ts
src/
  pages/StockPricesPage.tsx                      # new
  pages/StocksPage.tsx, App.tsx
tests/
  contract/yahoo.test.ts                         # new: one request against the real source
```

No new domain folder; `clients/stocks/` is a new client folder beside `clients/rates/`.

## Boundaries

- [electron/README.md](../../electron/README.md): services return `Result`; an online call goes through `httpGet` and
  an injected client, so tests of the service use a fake client; services are wired only in `createServices`; the
  ticker and the trading currency of a listed price come from `StockService`.
- A service that needs facts of another table asks the service of that table: the earliest investment dates come from
  `InvestmentService`, the status and the trading currency are written through `StockService`.
- [src/README.md](../../src/README.md): the pages are configured through `DataPage`; the status badge and the sync
  button are the components Currencies uses.
- Behavior goes to new `docs/stock-prices.md`, to [stocks.md](../stocks.md), [investments.md](../investments.md),
  [data-storage.md](../data-storage.md), [online-requests.md](../online-requests.md), and
  [user-interface.md](user-interface.md).
- Later releases, not here: holdings and their value, the reports that depend on prices and their notice of updated
  prices (they will listen to `onPricesChanged`), the header sync indicator for prices, Linked Fees, IBKR Import.
