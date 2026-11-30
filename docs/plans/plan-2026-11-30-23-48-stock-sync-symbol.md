Status: Approved (2026-11-30)

# Plan — Stock Sync Symbol

## Reference

[design-2026-11-30-23-48-stock-sync-symbol.md](../design/design-2026-11-30-23-48-stock-sync-symbol.md)

## Behaviors to test

1. sync asks the source for the sync symbol of a stock that has one, and for the ticker of one that has none →
   tests/unit/stock-prices/stock-prices.sync.test.ts
2. a stock is created with a sync symbol stored in capitals without surrounding spaces, and none by default →
   tests/unit/stocks/stocks.crud.test.ts
3. a sync symbol in the wrong format is rejected with `Invalid sync_symbol: <value>. Expected format: AAPL`, and two
   stocks may share one → tests/unit/stocks/stocks.crud.test.ts
4. an update sets the sync symbol, and an empty value clears it → tests/unit/stocks/stocks.crud.test.ts
5. setting or changing the sync symbol of an unverified stock makes it verified, and keeps its prices →
   tests/unit/stock-prices/stock-prices.sync.test.ts
6. a batch update of the sync symbol is rejected → tests/unit/stocks/stocks.crud.test.ts
7. the sync symbol is exported as stored and imported back, a blank cell meaning none →
   tests/unit/stocks/stocks.import.test.ts
8. a field with info shows an Info icon after its label whose tooltip is the text, on hover and on focus, and the text
   describes the control → tests/component/base/TextInput.test.tsx
9. a field with info and no visible label shows no icon → tests/component/base/TextInput.test.tsx
10. Sync Symbol is hidden in the table until ticked in Columns, and shown in Stock Details →
    tests/component/pages/StocksPage.test.tsx
11. Add / Edit has Sync Symbol after Ticker, with its info text, and sends it; an empty one is sent as none →
    tests/component/pages/StocksPage.test.tsx
12. the Unverified tooltip says to set the sync symbol, change the ticker, or add prices by hand →
    tests/component/pages/StocksPage.test.tsx

## Out of scope

- Finding the sync symbol by itself (searching Yahoo for a ticker or an ISIN).
- Re-fetching prices already stored when the sync symbol changes.
- Info texts on other fields of other pages.
