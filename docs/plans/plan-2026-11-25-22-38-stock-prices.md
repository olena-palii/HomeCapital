# Plan: Stock Prices

Status: Approved (2026-11-25)

## Reference

[design-2026-11-25-22-27-stock-prices.md](../design/design-2026-11-25-22-27-stock-prices.md)

## Behaviors to test

### Prices

1. creates a price with a date, a stock, and a close, and lists it with the ticker and the trading currency of its
   stock → tests/unit/stock-prices/stock-prices.crud.test.ts
2. rejects a close of 0 or less, more than 6 decimals, a date that is not a day, and a future date, each with its
   message → tests/unit/stock-prices/stock-prices.crud.test.ts
3. a ticker written as `vt` points at the stored stock `VT`; a ticker no stock has adds the stock; a price that fails
   to save adds no stock → tests/unit/stock-prices/stock-prices.crud.test.ts
4. a price added for a stock and day that already has one replaces the stored price; a price added or edited by hand
   has the origin `manual` → tests/unit/stock-prices/stock-prices.crud.test.ts
5. bulk update is rejected with `Batch update is not supported`; bulk delete returns the number deleted →
   tests/unit/stock-prices/stock-prices.crud.test.ts
6. lists by date, newest first, then by ticker, by default; filters by date range, stock, and origin; searches the
   date and the ticker → tests/unit/stock-prices/stock-prices.list.test.ts
7. `options` gives the stocks of the stored prices → tests/unit/stock-prices/stock-prices.list.test.ts
8. export writes `date`, `stock`, `close`, `currency`, and `origin` as `Entered`, `Fetched`, or `Imported` →
   tests/unit/stock-prices/stock-prices.import.test.ts
9. import reads `date`, `stock`, and `close`, marks the prices `imported`, and adds a stock for a new ticker once →
   tests/unit/stock-prices/stock-prices.import.test.ts
10. an import row that differs from the stored price of its stock and day replaces it; an equal row is a duplicate; an
    exported file imports back as is → tests/unit/stock-prices/stock-prices.import.test.ts
11. deleting a stock deletes its prices; a stock with prices and no records can be deleted →
    tests/unit/stocks/stocks.references.test.ts

### Yahoo client

12. reads the closes of the asked days in the time zone of the exchange, with the currency of the stock, rounded to 6
    decimals, and skips days without a close → tests/unit/clients/yahoo.test.ts
13. an unknown ticker throws `StockNotFound`; any other failure throws `ClientError` → tests/unit/clients/yahoo.test.ts
14. the real source answers a request for `VT` with closes and `USD` → tests/contract/yahoo.test.ts

### Sync tracker

15. a call of `run` while the work runs gets the result of the running work; a later call runs again →
    tests/unit/core/sync-tracker.test.ts
16. a key started twice is syncing until it ended twice; `onChanged` is called only when the set of keys changes →
    tests/unit/core/sync-tracker.test.ts

The rate sync keeps its tests as they are (`tests/unit/rates/rates.sync-*.test.ts`); they pin its behavior on
`SyncTracker` and on `core/coverage.ts`.

### Sync of prices

17. a sync fetches a stock with investments from its earliest investment to yesterday and stores the closes as
    `fetched` → tests/unit/stock-prices/stock-prices.sync.test.ts
18. a stock with dividends only, or with no records, is not fetched → tests/unit/stock-prices/stock-prices.sync.test.ts
19. a second sync asks only for the days not asked yet plus the last 3 asked days; a day without a close is not asked
    again → tests/unit/stock-prices/stock-prices.sync-coverage.test.ts
20. a sync never changes a stored price; deleting a price makes the next sync ask for its day again →
    tests/unit/stock-prices/stock-prices.sync-coverage.test.ts
21. an earlier investment added later makes the next sync ask for the days before the asked ones →
    tests/unit/stock-prices/stock-prices.sync-coverage.test.ts
22. the first fetched prices set the trading currency of a stock that has none; a currency the app does not support,
    and a stock that has one, are left as they are → tests/unit/stock-prices/stock-prices.sync.test.ts
23. a ticker the source does not know marks the stock unverified, and later syncs skip it; changing the ticker makes
    the next sync fetch it again → tests/unit/stock-prices/stock-prices.sync.test.ts
24. an offline, throttled, or server failure lists the stock in `failed`, leaves it verified, stores the prices of the
    other stocks, and is tried again by the next sync → tests/unit/stock-prices/stock-prices.sync.test.ts
25. `sync` while a sync runs returns the result of the running sync; a stock that gets an investment while a sync runs
    is fetched by the same sync → tests/unit/stock-prices/stock-prices.sync.test.ts
26. the status of a stock is `unverified`, `missing`, `synced`, or `outdated` by the rules of the design, null without
    investments, and `synced` becomes `outdated` the next day → tests/unit/stock-prices/stock-prices.sync-status.test.ts
27. the sync status says which stocks are being downloaded, and `onSyncChanged` is called when a download starts and
    ends → tests/unit/stock-prices/stock-prices.sync-status.test.ts
28. `onPricesChanged` is called with the stocks and days after a create, an update, a delete, an import, and a sync
    that stored prices, and not after a sync that stored none → tests/unit/stock-prices/stock-prices.sync.test.ts
29. a write of investments (create, update, bulk update, import) starts a sync when a stock with investments is not
    synced; it starts none when every such stock is synced or unverified →
    tests/unit/investments/investments.stock.test.ts
30. `startServices` syncs the prices after the rates → tests/unit/stock-prices/stock-prices.start.test.ts

### Stocks and other services

31. the status of a stock is not an input of create, update, bulk update, or import, and is not exported →
    tests/unit/stocks/stocks.crud.test.ts
32. export writes `stock_prices.csv`; an exported folder imported into an empty database gives the same prices; Import
    and Replace All Data deletes the stored prices with their stocks → tests/unit/transfer/transfer.test.ts
33. the migration creates `stock_prices`, its view, `stock_price_syncs`, and the `status` of stocks →
    tests/unit/db/migrator.test.ts
34. `stockPrices` exposes the record methods, `options`, `syncStatus`, and `sync`; the renderer is told when a price
    download starts or ends and when prices changed → tests/unit/ipc/handlers.test.ts

### Pages

35. Stocks shows the Status column with Synced, Outdated, Missing, and Unverified, each with its tooltip, and an empty
    cell for a stock without investments → tests/component/pages/StocksPage.test.tsx
36. Sync prices starts a sync, is disabled and reads "Syncing..." while one runs, and the stocks being downloaded show
    "Syncing..." → tests/component/pages/StocksPage.test.tsx
37. the statuses of Stocks load again when a price download starts or ends →
    tests/component/pages/StocksPage.test.tsx
38. the Stock Prices page shows the columns Date, Stock, Close, Ccy, Source, with the source by its name →
    tests/component/pages/StockPricesPage.test.tsx
39. the Stocks and Source filters send the chosen values; the page follows the year →
    tests/component/pages/StockPricesPage.test.tsx
40. Add starts with yesterday; Save sends the date, the stock, and the close →
    tests/component/pages/StockPricesPage.test.tsx
41. the selection bar offers Delete and no Bulk Update → tests/component/pages/StockPricesPage.test.tsx
42. the table loads again when prices changed in the background → tests/component/pages/StockPricesPage.test.tsx
43. Sync prices stands before Add on Stock Prices and starts a sync →
    tests/component/pages/StockPricesPage.test.tsx
44. Sync rates stands before Add on Rates, starts a sync, and reads "Syncing..." while rates are downloaded →
    tests/component/pages/RatesPage.test.tsx
45. rates written in the background load the Rates table again without a refresh pill; the load waits while the
    details panel or a dialog is open → tests/component/pages/RatesPage.test.tsx
46. the menu item Stock Prices opens the Stock Prices page, not the placeholder →
    tests/component/layout/App.test.tsx
47. a price added on the Stock Prices page is listed with its stock → tests/e2e/app.spec.ts

### Docs, in the commits of the behaviors they describe

- `docs/stock-prices.md` (new), `docs/stocks.md`, `docs/investments.md`, `docs/data-storage.md`,
  `docs/online-requests.md`, `docs/design/user-interface.md` (a new section for Stock Prices, Status and Sync prices
  in Stocks, the roadmap), `electron/README.md`, `README.md`.
- Version and changelog at the end, with the update-changelog skill.

## Out of scope

- Holdings, their value over time, and the reports that depend on prices.
- The notice of updated prices on reports, and stock prices in the sync indicator of the header.
- A sync after a write of a stock or a dividend.
- Linked fees and IBKR import.
