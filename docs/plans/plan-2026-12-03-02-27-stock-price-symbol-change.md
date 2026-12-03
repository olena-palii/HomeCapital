# Plan: Stock Price Symbol Change and Late History

Status: Approved (2026-12-03)

## Reference

[design-2026-12-03-02-25-stock-price-symbol-change.md](../design/design-2026-12-03-02-25-stock-price-symbol-change.md)

## Behaviors to test

1. a new sync symbol on a synced stock replaces its fetched closes with those of the new symbol over the whole range,
   without a call to sync → tests/unit/stock-prices/stock-prices.sync.test.ts
2. a new ticker on a stock without a sync symbol does the same; a new ticker on a stock with a sync symbol keeps the
   prices and asks the source for nothing → tests/unit/stock-prices/stock-prices.sync.test.ts
3. a symbol change keeps the entered and the imported prices of the stock, and the sync does not replace them
   → tests/unit/stock-prices/stock-prices.sync.test.ts
4. an update that leaves the symbol as it was keeps the prices and the asked days
   → tests/unit/stock-prices/stock-prices.sync.test.ts
5. a symbol changed while a sync fetches the stock stores nothing of the old symbol, and the same sync fetches the new
   one → tests/unit/stock-prices/stock-prices.sync.test.ts
6. the price listeners are told the days of the closes a symbol change deleted
   → tests/unit/stock-prices/stock-prices.sync.test.ts
7. a stock whose first price is more than 10 days after its earliest investment is missing, though the source was
   asked for every day → tests/unit/stock-prices/stock-prices.sync-status.test.ts
8. a stock whose first price is up to 10 days after its earliest investment is synced
   → tests/unit/stock-prices/stock-prices.sync-status.test.ts
9. a day before the first close is valued at that close when it is at most 10 days later, with its date as the price
   date → tests/unit/portfolio/portfolio.valuation.test.ts
10. a day more than 10 days before the first close has no price → tests/unit/portfolio/portfolio.valuation.test.ts
11. the Missing status of a stock shows the new tooltip → tests/component/pages/StocksPage.test.tsx (only if the
    suite already asserts the tooltip text of a status; otherwise the existing text is updated with no new test)
12. a symbol changed while a sync fetches the stock, whose old symbol the source then does not know, leaves the stock
    verified and not failed → tests/unit/stock-prices/stock-prices.sync.test.ts

Already owned, not repeated: a stock with full history is synced, and a stock with no price is missing
(`stock-prices.sync-status.test.ts`); the last close up to a day values a holding (`portfolio.valuation.test.ts`).

Docs with the code: `docs/stock-prices.md`, `docs/stocks.md`, the valuation rule in `docs/reports.md`, the status
tooltip in `docs/design/user-interface.md`, `CHANGELOG.md`.

## Out of scope

- A new status or badge for a late history: it is shown as Missing.
- Changing or resetting the trading currency of a stock on a symbol change.
- Removing imported or entered prices on a symbol change.
- A calendar of exchange holidays.
