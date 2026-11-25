# Plan: Investments

Status: Approved (2026-11-25)

## Reference

[design-2026-11-25-19-56-investments.md](../design/design-2026-11-25-19-56-investments.md)

## Behaviors to test

### Investments service

1. creates a buy with a date, a broker, a stock, a quantity, a price, and a currency, and lists it with the ticker of
   its stock → tests/unit/investments/investments.crud.test.ts
2. computes the proceeds as quantity × price rounded to cents, ignores a sent `original_amount`, and computes them
   again when the quantity or the price changes → tests/unit/investments/investments.crud.test.ts
3. rejects a quantity of 0 or less, a negative price, more than 6 decimals, and an unknown operation, each with its
   message → tests/unit/investments/investments.crud.test.ts
4. rejects an institution that is not a broker → tests/unit/investments/investments.crud.test.ts
5. a ticker written as `vt` points at the stored stock `VT`; a ticker no stock has adds the stock; an investment that
   fails to save adds no stock → tests/unit/investments/investments.stock.test.ts
6. a list row carries the asset class of its stock, and shows the new one after the stock changes →
   tests/unit/investments/investments.stock.test.ts
7. a list row carries `converted_price`, the converted proceeds divided by the quantity, and null when the proceeds
   are not converted → tests/unit/investments/investments.list.test.ts
8. lists by date, newest first, by default; filters by date range, operation, stock, broker, and original currency;
   searches the date, the proceeds, the ticker, and the description → tests/unit/investments/investments.list.test.ts
9. the summary totals the matching buys and the matching sales apart, each with its count and unconverted count →
   tests/unit/investments/investments.list.test.ts
10. `options` gives the stocks and the brokers of the stored investments; `originalCurrencies` gives their currencies →
    tests/unit/investments/investments.list.test.ts
11. batch update changes date, broker, operation, original currency, and description, and rejects any other field →
    tests/unit/investments/investments.crud.test.ts
12. export writes the columns of the design, with the broker by name and the stock by ticker →
    tests/unit/investments/investments.import.test.ts
13. import reads the required columns and the description, ignores `original_amount` and the converted columns, and
    adds a stock for a new ticker once → tests/unit/investments/investments.import.test.ts
14. an import row equal to a stored investment is a duplicate; identical rows of one file are counted; an exported
    file imports back as is → tests/unit/investments/investments.import.test.ts

### References

15. a stock with investments cannot be deleted, alone and in a batch; its relations list its investments →
    tests/unit/stocks/stocks.references.test.ts
16. a broker with investments cannot be deleted and cannot become a bank; its relations list its investments →
    tests/unit/institutions/institutions.references.test.ts

### Other services

17. the years include the years of investments → tests/unit/years/years.list.test.ts
18. an investment in a foreign currency is a source of the rates to sync →
    tests/unit/rates/rates.sync-coverage.test.ts
19. export writes `investments.csv`; an exported folder imported into an empty database gives the same investments;
    Import and Replace All Data deletes the stored investments → tests/unit/transfer/transfer.test.ts
20. the migration creates `investments`, its converted table, and its view → tests/unit/db/migrator.test.ts
21. `investments` exposes the record methods, `originalCurrencies`, and `options` → tests/unit/ipc/handlers.test.ts

### Pages

22. the Investments page shows the columns Date, Broker, Stock, Operation, Quantity, Price, Proceeds, Ccy, Asset
    Class, Description, with Operation and Asset Class as fixed value badges →
    tests/component/pages/InvestmentsPage.test.tsx
23. the page shows two totals, Total buy and Total sold, each with its count and unconverted warning →
    tests/component/pages/InvestmentsPage.test.tsx
24. Price and Proceeds follow the amounts toggle → tests/component/pages/InvestmentsPage.test.tsx
25. the Operation, Brokers, Stocks, and Original Currency filters send the chosen values →
    tests/component/pages/InvestmentsPage.test.tsx
26. Add has Buy chosen; Save sends date, broker, stock, operation, quantity, price, currency, and description →
    tests/component/pages/InvestmentsPage.test.tsx
27. picking a stock that has a trading currency sets Original Currency to it →
    tests/component/pages/InvestmentsPage.test.tsx
28. Bulk Update offers Date, Broker, Operation, Original Currency, and Description →
    tests/component/pages/InvestmentsPage.test.tsx
29. the details panel of a stock lists its investments and opens Investments with the Stocks filter set →
    tests/component/pages/StocksPage.test.tsx
30. the details panel of a broker lists its investments and opens Investments with the Brokers filter set →
    tests/component/pages/InstitutionsPage.test.tsx
31. the menu item Investments opens the Investments page, not the placeholder → tests/component/layout/App.test.tsx
32. the gallery mounts the operation badges → tests/component/gallery.test.tsx
33. an investment added on the Investments page is listed with its computed proceeds → tests/e2e/app.spec.ts

### Docs, in the commits of the behaviors they describe

- `docs/investments.md` (new), `docs/stocks.md`, `docs/institutions.md`, `docs/data-storage.md`,
  `docs/design/user-interface.md` (a new section for Investments, the icon table, the roadmap), `README.md`.
- Version and changelog at the end, with the update-changelog skill.

## Out of scope

- Linked fees: commissions and taxes saved with an investment, taxes saved with a dividend.
- Setting the asset class of a stock from an investment or its import.
- Stock prices, the Yahoo Finance client, sync, the price status of a stock, and the Stock Prices page.
- Holdings, their value over time, and the investment reports.
- IBKR import.
