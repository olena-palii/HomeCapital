Status: Approved (2026-12-05)

# Plan: Crypto Investments

Status: Approved (2026-12-05)

## Reference

[design-2026-12-05-15-59-crypto-investments.md](../design/design-2026-12-05-15-59-crypto-investments.md)

## Behaviors to test

### Crypto investments

1. creates a buy of USDT at Binance and returns it with its proceeds, quantity × price rounded to cents →
   tests/unit/crypto-investments/crypto-investments.crud.test.ts
2. converts the proceeds into each default currency and lists them in the chosen one →
   tests/unit/crypto-investments/crypto-investments.list.test.ts
3. updating the quantity or the price computes the proceeds again from the new and the kept values →
   tests/unit/crypto-investments/crypto-investments.crud.test.ts
4. accepts a quantity and a price with 8 decimals and rejects 9 →
   tests/unit/crypto-investments/crypto-investments.fields.test.ts
5. rejects an institution that is not a crypto exchange →
   tests/unit/crypto-investments/crypto-investments.fields.test.ts
6. a code no crypto currency has adds the crypto currency without a name; a failed save adds none →
   tests/unit/crypto-investments/crypto-investments.asset.test.ts
7. the asset is found by its code in any case →
   tests/unit/crypto-investments/crypto-investments.asset.test.ts
8. an asset code of a catalog currency is rejected with `<CODE> code is taken by a regular currency` →
   tests/unit/crypto-investments/crypto-investments.asset.test.ts
9. the summary totals the matching buys and sells separately, each with its unconverted →
   tests/unit/crypto-investments/crypto-investments.list.test.ts
10. the asset filter keeps the crypto investments of the given codes, and search matches the code and the name of
    the crypto currency → tests/unit/crypto-investments/crypto-investments.list.test.ts
11. `options('crypto_currency_id')` gives the crypto currencies of the stored crypto investments →
    tests/unit/crypto-investments/crypto-investments.list.test.ts
12. batch update changes the exchange of the selected crypto investments, and rejects quantity →
    tests/unit/crypto-investments/crypto-investments.batch.test.ts
13. export writes the exchange by its name and the asset by its code, and the file imports back as is →
    tests/unit/crypto-investments/crypto-investments.import.test.ts
14. import finds the exchange by name, adds a new asset once and counts it, and skips a row already stored →
    tests/unit/crypto-investments/crypto-investments.import.test.ts
15. crypto investments join the year list and the sync of rates →
    tests/unit/crypto-investments/crypto-investments.list.test.ts

### Crypto currencies

16. the quantity is the buys less the sells of the crypto investments, and with a year of those up to its 31
    December → tests/unit/crypto-currencies/crypto-currencies.quantity.test.ts (rewritten)
17. a crypto currency with crypto investments is kept on delete and keeps its code; its relations count them →
    tests/unit/crypto-currencies/crypto-currencies.references.test.ts (rewritten)
18. a crypto currency is created without a name →
    tests/unit/crypto-currencies/crypto-currencies.fields.test.ts

### Institutions

19. an exchange with crypto investments cannot become a bank or a broker →
    tests/unit/institutions/institutions.references.test.ts

### Removal of crypto accounts and crypto transfers

20. a transfer amount with 3 decimals is rejected → tests/unit/transfers/transfers.fields.test.ts
21. a crypto currency code as the currency of a transfer side is rejected as an unknown currency →
    tests/unit/transfers/transfers.fields.test.ts

`accounts.crypto.test.ts` and `transfers.crypto.test.ts` are deleted with the code; the crypto cases of the
balances, record accounts, fees, capital reports, data transfer, seed, and component tests are removed or rewritten
without crypto accounts.

### Fees

22. a withholding commission links to a crypto investment and the crypto investment lists it among its fees →
    tests/unit/fees/fees.link.test.ts
23. a commission linked to a crypto investment keeps the investment value it was sent with →
    tests/unit/commissions/commissions.linked-investment.test.ts
24. a listed fee linked to a crypto investment has the record `USDT buy` with its date and proceeds →
    tests/unit/fees/fees.items.test.ts
25. deleting a crypto investment leaves its fees linked to nothing → tests/unit/fees/fees.link.test.ts

### Data transfer

26. all data exported and imported again has the same crypto investments and their fee links →
    tests/unit/data-transfer/data-transfer.test.ts

### Renderer

27. the menu has the section Crypto after Investments with Crypto Investments and Crypto Currencies →
    tests/component/layout/App.test.tsx
28. Crypto Investments shows Quantity and Price with 2 decimals in the table and every significant decimal in the
    details → tests/component/pages/CryptoInvestmentsPage.test.tsx
29. the Exchange column is hidden by default → tests/component/pages/CryptoInvestmentsPage.test.tsx
30. Asset suggests the crypto currencies, each with its name after its code →
    tests/component/pages/CryptoInvestmentsPage.test.tsx
31. Total Buy and Total Sold show the summary of the list →
    tests/component/pages/CryptoInvestmentsPage.test.tsx
32. the Assets filter offers the crypto currencies of the crypto investments →
    tests/component/pages/CryptoInvestmentsPage.test.tsx
33. a related record of a crypto currency opens Crypto Investments with the Assets filter set →
    tests/component/pages/CryptoCurrenciesPage.test.tsx
34. a crypto currency is added without a name → tests/component/pages/CryptoCurrenciesPage.test.tsx
35. a crypto investment is offered among the records of a commission and shown in its For column →
    tests/component/pages/CommissionsPage.test.tsx
36. Stocks names the ticker Ticker Symbol in Add / Edit and Details →
    tests/component/pages/StocksPage.test.tsx
37. Accounts, Balances, and Transfers offer no Crypto type, and the transfer dialog no crypto card →
    existing page tests, crypto cases removed

### Docs and release

- `docs/crypto-investments.md` (new), `docs/crypto-currencies.md`, `docs/accounts.md`, `docs/transfers.md`,
  `docs/institutions.md`, `docs/balances.md`, `docs/expenses.md`, `docs/fees.md`, `docs/commissions.md`,
  `docs/taxes.md`, `docs/data-storage.md`, `docs/stocks.md`, `docs/design/user-interface.md`,
  `electron/README.md`, `docs/architecture/grand-capital.c4`, `CHANGELOG.md`, version bump.

## Out of scope

- Prices of crypto currencies and their valuation.
- Crypto investments in any report.
- Migration of existing crypto accounts and crypto transfers.
- Linking imported statement transactions to investments and crypto investments (Transactions release).
- A setting for the decimals shown in tables.
