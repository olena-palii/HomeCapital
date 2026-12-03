# Stock Prices

## Purpose

Keep the daily closing price of every stock the user invested in on the user's machine, filled in from an online
source and still usable offline, so holdings can later be valued on any day.

## Capabilities

- [Sync prices](#sync-prices) — see which stocks are up to date, and fetch the closes that are missing
- [Resync a stock](#resync-a-stock) — delete every price of one stock and fetch them again
- [Single-price CRUD](#single-price-crud) — add, update, delete one price at a time
- [List and browse](#list-and-browse) — sort, filter by stock and source, search, paginate
- [Batch delete](#batch-delete) — delete many prices in one call
- [Export](#export) — export selected prices as a table with chosen columns
- [Import](#import) — load prices from a table file, row by row

## Global rules

- [ ] A price is the close of one [stock](stocks.md) on one calendar day, in the trading currency of the stock (e.g.
      `VT` on `2025-03-10` is `116.3` USD).
- [ ] There is at most one price per stock and day.
- [ ] A close must be greater than 0 (`Close must be greater than 0`) and has up to 6 decimals
      (`Close must have 6 decimals or less`).
- [ ] Dates are written `YYYY-MM-DD`, must be real calendar days, and cannot be in the future.
- [ ] The stock is named by its ticker, as in a [dividend](dividends.md#global-rules); a ticker no stock has adds the
      stock to [Stocks](stocks.md). A price that fails to save adds no stock.
- [ ] Prices fetched online never replace a price that is already stored. Prices the user enters or imports always
      replace the stored price.
- [ ] Every price records its source: entered, imported, or fetched. Adding or editing a price by hand marks it as
      entered; an import that adds or replaces a price marks it as imported. The user cannot set the source directly.
- [ ] The online source is Yahoo Finance. It needs no account or key. Its closes are adjusted for splits but not for
      dividends, are the closes of the day in the time zone of the exchange, and are rounded to 6 decimals. The ticker
      is sent as stored. Requests follow [Online requests](online-requests.md).
- [ ] Deleting a stock deletes its prices. Prices are not related records of a stock: a stock with prices and no
      records can be deleted.

## Shared concept: selection model

Batch delete and export pick their prices as described in the
[selection model of Rates](rates.md#shared-concept-selection-model).

## Shared concept: sync status

Only a stock with [investments](investments.md) needs prices. Each such stock has one sync status, the first that
applies; a stock without investments has none:

| Status         | When                                                                                   |
| -------------- | -------------------------------------------------------------------------------------- |
| Unverified     | The online source does not know its symbol                                             |
| Missing prices | It has no price, or its first price is more than 10 days after its earliest investment |
| Synced         | The source was asked for every day from its earliest investment to yesterday           |
| Not up to date | Otherwise: it has prices, but some days up to yesterday were not asked for yet         |

A first price up to 10 days after the earliest investment is not a gap: the investment was made on a weekend or an
exchange holiday. A later first price means the source has no history for the first investments, usually because the
symbol names another security there: the user sets the [sync symbol](stocks.md#global-rules) or adds the prices by
hand.

---

### Sync prices

**Purpose.** Show which stocks have every price they need, and fetch whatever is missing in one go.

**Workflow.**

1. User opens the app, or writes investments; a sync starts in the background.
2. Alternatively, the user starts a sync.
3. For every stock with investments that is not unverified, the app asks the online source for the days from the
   stock's earliest investment to yesterday that it was not asked for yet, and stores the closes of the days without a
   price.
4. The app reports how many prices were added and which stocks failed, each with the reason.
5. User sees the [sync status](#shared-concept-sync-status) of each stock.

**Rules.**

- [ ] A stock with dividends only, or with no records, is never fetched, also when it has prices.
- [ ] The source is asked for the [sync symbol](stocks.md#global-rules) of a stock that has one, and for its ticker
      otherwise.
- [ ] A sync starts when the app opens, after the sync of the exchange rates; when the user starts it; and after a
      write of investments (add, edit, bulk update, import) or a change of the symbol of a stock, when a verified
      stock with investments has days the source was not asked for.
- [ ] The app remembers which days the source answered a request for, per stock, even when it returned no close (a
      weekend). A failed request is not remembered. Deleting a price forgets the days around it, so the next sync asks
      for them again.
- [ ] A sync asks only for the days the source was not asked for yet, plus the last 3 asked days.
- [ ] An investment earlier than the earliest one makes the next sync ask for the days before the asked ones.
- [ ] A sync adds only missing days and never changes stored prices.
- [ ] The first fetched prices set the trading currency of a stock that has none. A currency the app does not support
      is not set.
- [ ] A symbol the source does not know marks the stock as unverified, and later syncs do not fetch it. Changing the
      ticker or the sync symbol of the stock clears the mark. The stock is listed by its ticker among the failed ones
      of that sync.
- [ ] Changing the symbol the source knows a stock by (the sync symbol, or the ticker of a stock without one) deletes
      the fetched prices of the stock, forgets the days asked for, and starts a sync, which fetches the whole history
      under the new symbol. Prices the user entered or imported are kept, and the sync does not replace them. A new
      ticker on a stock with a sync symbol changes nothing.
- [ ] A symbol changed while a sync fetches the stock: the closes of the old symbol are not stored, and the same sync
      fetches the new symbol. A failure of the fetch under the old symbol does not mark the stock as unverified and
      does not list it as failed.
- [ ] A symbol change keeps the trading currency of the stock.
- [ ] Offline, throttled, unreachable, and server failures do not mark the stock; it is listed as failed and fetched
      again by the next sync.
- [ ] When some stocks fail, the prices of the others are still stored.
- [ ] "Yesterday" follows the clock, so a stock that was synced becomes not up to date the next day until the next
      sync.
- [ ] Starting a sync while one is running returns the running sync's result instead of syncing again.
- [ ] Stocks that get investments while a sync runs are fetched by the same sync.
- [ ] The app tells its pages when a download starts and ends, and when a sync stored prices.

---

### Resync a stock

**Purpose.** Replace prices that are wrong at their source or were entered or imported by mistake, which a sync never
changes.

**Workflow.**

1. User asks to resync one stock and confirms.
2. The app deletes every stored price of the stock and forgets the days it asked the source for.
3. A sync starts in the background and fetches the stock from its earliest investment to yesterday.
4. User sees the stock as syncing until the download ends, then its new [sync status](#shared-concept-sync-status).

**Rules.**

- [ ] Every price of the stock is deleted, whatever its source: entered, imported, and fetched.
- [ ] Without a network connection the resync is refused with `No network connection`, and nothing is deleted.
- [ ] A resync of a stock that does not exist is refused.
- [ ] The prices of the other stocks are kept, and the source is not asked for them.
- [ ] The sync follows the rules of [Sync prices](#sync-prices): a stock without investments and an unverified stock
      are not fetched, so their prices are only deleted. An unverified stock stays unverified.
- [ ] A resync asked for while a sync runs fetches the stock after that sync ends.
- [ ] The stock is syncing from the resync until its download ends, and the app tells its pages once, when it ends,
      that prices changed.
- [ ] When the download fails, the stock is left without prices, and the next sync fetches it.

---

### Single-price CRUD

**Purpose.** Let the user enter or correct a price by hand.

**Workflow.**

1. User adds the close `116.3` of `VT` for `2025-03-10`.
2. User corrects it to `116.35`.
3. User deletes a price they no longer need.

**Rules.**

- [ ] Adding a price for a stock and day that already has one replaces the stored price.
- [ ] Any stored price can be deleted, whatever its source.
- [ ] Changing many prices in one call is not supported and returns `Batch update is not supported`.

---

### List and browse

**Purpose.** Let the user find and review stored prices.

**Rules.**

- [ ] Every listed price carries the ticker of its stock.
- [ ] Every listed price carries the trading currency of its stock, or none when the stock has none.
- [ ] Listing returns prices by date descending, then by ticker A→Z, by default; sort supports the date, the stock (by
      ticker), the close, and the source.
- [ ] Sorting by a column the list does not have is an error that names the column and lists the sortable columns.
- [ ] The stock filter accepts any number of tickers and shows prices of any selected stock; selecting none shows all
      prices. It offers the stocks that have prices.
- [ ] The source filter accepts any number of sources (entered, fetched, imported) and shows prices of any selected
      source; selecting none shows all prices, and a value that is not a source is ignored. It applies to batch delete
      and export too.
- [ ] The date range filter includes both end dates; either end can be left open.
- [ ] Search is a partial match on the date as written (`YYYY-MM-DD`) and a partial, case-insensitive match on the
      ticker.

---

### Batch delete

**Purpose.** Let the user delete many prices in one call.

**Rules.**

- [ ] Selection follows the [shared selection model](#shared-concept-selection-model).
- [ ] The call returns the number of prices deleted.

---

### Export

**Purpose.** Let the user export selected prices as a table with chosen columns.

**Rules.**

- [ ] Selection follows the [shared selection model](#shared-concept-selection-model).
- [ ] Columns can be `date`, `stock` (the ticker), `close`, `currency` (the trading currency of the stock), and
      `origin` (the source).
- [ ] An empty column list, a repeated column, or an unknown column is rejected with a clear error before anything is
      exported.
- [ ] An export with the columns `date`, `stock`, and `close` can be imported back as is.
- [ ] The source is exported as `Entered`, `Fetched`, or `Imported`.

---

### Import

**Purpose.** Let the user bulk-load prices from a table file. Each row is validated on its own so bad rows never block
the rest.

**Workflow.**

1. User picks a table file whose header names the columns `date`, `stock`, and `close`, or says which file column holds
   each of them (see [Import formats](import.md)).
2. The app validates each row. New prices are added, changed prices replace the stored ones, and rows equal to what is
   stored are skipped.
3. The app reports the counts and tables as [Rates](rates.md#import) do, plus the number of stocks it added.
4. Columns the import does not read, such as `currency` and `origin`, are ignored.

**Rules.**

- [ ] The stock is read by ticker, ignoring case. A ticker no stock has adds the stock, as for
      [stocks named by records](stocks.md#stocks-named-by-records).
- [ ] A row whose close differs from the stored price of that stock and day replaces it, whatever the stored price's
      source.
- [ ] A row equal to the stored price is counted as a duplicate.
- [ ] A row with a bad date, a bad number, or a ticker in the wrong format is not imported; the import continues with
      the next row.
