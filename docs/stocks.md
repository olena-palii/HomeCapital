# Stocks

## Purpose

Keep one list of the stocks the user's records name, each with its asset class, trading currency, and description, so dividends and investments point at a
stock instead of repeating its ticker, and stocks can be grouped by asset class.

## Capabilities

- [Single-stock CRUD](#single-stock-crud) — add, update, delete one at a time
- [List and browse](#list-and-browse) — sort, filter by asset class, search, paginate
- [Batch update](#batch-update) — change the asset class of many stocks
- [Batch delete](#batch-delete) — delete many stocks in one call
- [Export](#export) — export selected stocks as a table with chosen columns
- [Import](#import) — load stocks from a table file, row by row
- [Stocks named by records](#stocks-named-by-records) — a new ticker in a dividend or an investment adds its stock

## Global rules

- [ ] A stock has a ticker, an optional sync symbol, an optional asset class, an optional currency, and an optional
      description.
- [ ] The ticker is required and has the format of the stock of a [dividend](dividends.md#global-rules): letters and
      digits, with `.` or `-` inside it (`AAPL`, `BRK.B`, `VOW3.DE`, `RDS-A`). It is stored in upper case, without
      surrounding spaces, and is unique ignoring case: a second `vt` is a "Duplicate entry". Any other value is
      rejected with `Invalid ticker: <value>. Expected format: AAPL`.
- [ ] The sync symbol is the symbol the source of [stock prices](stock-prices.md#sync-prices) knows the stock by,
      when it is not the ticker: a broker writes `WEBN`, the source knows `WEBN.DE`. It has the format of the ticker
      and is stored the same way, but it is not unique; any other value is rejected with
      `Invalid sync_symbol: <value>. Expected format: AAPL`.
- [ ] The asset class is `bonds`, `reit`, `commodities`, or `equities`, or none. Any other value is rejected with
      `Invalid asset_class: <value>. Expected format: bonds | reit | commodities | equities`.
- [ ] The currency is the trading currency of the stock: the currency its exchange quotes it in (`VT` is USD,
      `VWCE.DE` is EUR). It is one of the supported currencies, or none. A record of the stock may be in another
      currency.
- [ ] The description says what the stock is, in up to 500 characters; surrounding spaces are dropped.
- [ ] A stock also has a status the app sets: verified, or unverified once the source of
      [stock prices](stock-prices.md#sync-prices) answered that it does not know its symbol. The user cannot set it:
      it is ignored in a create, an update, and an import, rejected in a batch update, and not exported. Changing
      the ticker or the sync symbol of an unverified stock makes it verified again.
- [ ] Changing the symbol the source knows the stock by (the sync symbol, or the ticker of a stock without one)
      makes its prices be [fetched anew](stock-prices.md#sync-prices) under the new symbol.
- [ ] The first prices fetched for a stock without a currency set its currency.
- [ ] A stock that records point at cannot be deleted; the reason is
      `Stocks with related records cannot be deleted. Please delete or reassign the records first.`
- [ ] [Prices](stock-prices.md) are not records of a stock: a stock with prices can be deleted, and its prices are
      deleted with it.
- [ ] Stocks do not depend on the year.

## Shared concept: selection model

Batch update, batch delete, and export pick their stocks as described in the
[selection model of Categories](categories.md#shared-concept-selection-model).

---

### Single-stock CRUD

**Purpose.** Let the user add, update, and delete one stock at a time.

**Workflow.**

1. User adds the stock `VT` with the asset class equities and the currency USD.
2. User sets the asset class of `BNDX` to bonds.
3. User deletes a stock no record names.

**Rules.**

- [ ] Update accepts a partial set of fields; fields not included keep their current values.
- [ ] Sending an empty sync symbol, asset class, currency, or description in an update clears it.
- [ ] A stock that records point at is kept when deleted, with the reason of the [global rules](#global-rules).

---

### List and browse

**Purpose.** Let the user find and review stocks.

**Rules.**

- [ ] Listing is sorted by ticker A→Z by default; sort supports ticker, asset class, and currency.
- [ ] The asset class filter accepts any number of classes; selecting none shows every stock.
- [ ] Search is a partial, case-insensitive match on the ticker.
- [ ] Pagination and empty results behave as for [Categories](categories.md#list-and-browse).
- [ ] The related records of a stock are its dividends, then its investments, each with their count and original
      currencies, and each only when the stock has any.

---

### Batch update

**Purpose.** Set the same asset class on many stocks in one call.

**Rules.**

- [ ] Selection follows the [shared selection model](#shared-concept-selection-model).
- [ ] Only the asset class can be changed; any other field is rejected with
      `Batch update is not supported for <field> field`.
- [ ] Sending an empty asset class clears it on every selected stock.

---

### Batch delete

**Purpose.** Delete many stocks in a single call.

**Rules.**

- [ ] Selection follows the [shared selection model](#shared-concept-selection-model).
- [ ] Stocks that records point at are kept and the others are deleted; each kept stock is reported by ticker with the
      reason, so the app can say "Cannot delete 2 stocks: VT, BNDX."

---

### Export

**Purpose.** Export stocks as a table with chosen columns.

**Rules.**

- [ ] Columns can be `ticker`, `sync_symbol`, `asset_class`, `currency`, and `description`, written as stored, except
      `asset_class` with a capital first letter (`Equities`); a value that is not set is an empty cell.
- [ ] The file is saved as `stocks-{today}.csv`.
- [ ] An export can be imported back as is.

---

### Import

**Purpose.** Bulk-add stocks from a table file.

**Rules.**

- [ ] `ticker` is required; `sync_symbol`, `asset_class`, `currency`, and `description` are optional, and a blank cell means none.
- [ ] The ticker, the sync symbol, and the asset class are read ignoring case: `vt` is `VT`, `REIT` is `reit`.
- [ ] A row whose ticker is already stored, or appears earlier in the file, is a duplicate and skipped.
- [ ] Rows are validated one by one and the result is reported, as for [Categories](categories.md#import).

---

### Stocks named by records

**Purpose.** Add a stock the first time a record names its ticker.

**Rules.**

- [ ] A [dividend](dividends.md) that names a ticker no stock has adds the stock, without an asset class and a
      currency, in the same save or import row; a ticker a stock has is reused.
- [ ] A dividend that fails to save adds no stock.
- [ ] An [investment](investments.md) names its stock the same way.
- [ ] An import reports the number of stocks it added.
