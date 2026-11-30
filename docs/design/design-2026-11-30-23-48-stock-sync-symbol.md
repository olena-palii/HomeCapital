Status: Approved (2026-11-30)

# Design — Stock Sync Symbol

## Problem

A broker names a stock by its plain symbol (IBKR writes `WEBN`, `VWRA`), while Yahoo Finance knows exchange-listed
stocks only with a suffix (`WEBN.DE`, `VWRA.L`). Today the sync asks Yahoo for the ticker itself, so such a stock
becomes unverified, and renaming the ticker would make every later statement import add a second stock.

## Public interface

`StockService` (in `electron/services/stocks.ts`):

- `create`, `update`, `import`, `export`, `get`, `list` take and return the new optional field `sync_symbol`.
- `sync_symbol` has the ticker format (`TickerField`, the same error `Invalid sync_symbol: <value>. Expected format:
AAPL`), is stored in upper case without surrounding spaces, and is not unique: two stocks may share one.
- An empty value in an update clears it.
- `update` makes an unverified stock verified again when its ticker or its sync symbol changes.
- It is not a batch field: a batch update of it is rejected as for any other field but the asset class.

`StockPriceService` (in `electron/services/stock-prices.ts`):

- `sync` asks the prices client for `sync_symbol` when the stock has one, otherwise for its ticker. Nothing else of
  the sync changes: a symbol the source does not know marks the stock unverified, the failed entry names the stock by
  its ticker, and stored prices and the days already asked for are kept when the symbol changes.

DTO: `StockDto` gains `sync_symbol: string | null`.

## Data model

Changed table `stocks`:

| column      | type | notes    |
| ----------- | ---- | -------- |
| sync_symbol | TEXT | nullable |

Migration `0027_<generated>.sql`: `ALTER TABLE stocks ADD sync_symbol text`.

## Module shape

Lives under the existing stocks and stock-prices domains; no new domain.

- `electron/db/schema/stocks.ts` — the column.
- `electron/services/stocks.ts` — the field and the re-verification in `update`.
- `electron/services/stock-prices.ts` — `stocksToSync` passes the symbol to fetch.
- `src/pages/StocksPage.tsx` — a Sync Symbol column hidden until ticked in Columns (so it shows in Stock Details), a
  field in Add / Edit after Ticker (optional, placeholder `VWCE.DE`, with the info text "The symbol Yahoo Finance
  knows the stock by, such as VWRA.L for VWRA on the London Stock Exchange. Leave empty to use the ticker."), and an
  optional import column. The Unverified tooltip becomes "Yahoo Finance does not know this ticker." / "Set the sync
  symbol, change the ticker, or add prices by hand."
- `src/components/base/FieldFrame.tsx` — a new optional `info` text of every form field (`FieldProps`), so
  `TextInput` and the other fields pass it on: an `Info` icon (14px, `text-secondary`) after the label shows the text
  in a `Tooltip` on hover and keyboard focus. The text is also the accessible description of the control
  (`aria-describedby`, next to the error). A field without a visible label shows no icon.
  `docs/design/user-interface.md` 2.5 gets the rule.

## Architecture map

None.

## Boundaries

- `electron/README.md`: fields only describe values; the fallback to the ticker lives in `StockPriceService`, not in a
  field or the client. The client keeps taking a plain symbol and stays unaware of stocks.
- `src/README.md`: the page only configures `DataPage`; the hidden column uses the existing `hidden` column option.
  The info icon lives in `components/base`, which knows nothing of stocks; the page passes only the text.
