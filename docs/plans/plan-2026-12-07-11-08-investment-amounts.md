# Investment Amounts: storage, services, and pages

Status: Approved (2026-12-07)

## Reference

[Design](../design/design-2026-12-07-10-59-investment-amounts.md). Built on Transaction Links.

## Behaviors to test

Built in this order. Each part ends in a commit on the branch `investment-amounts`. One migration for the whole
release, regenerated when a later part changes the schema. What the two tables share is tested once, on
investments, unless crypto investments have a rule of their own. The tests of today that write a price move to the
amount.

### 1. Amount and price of a trade

Owner: `tests/unit/investments/investments.crud.test.ts`, unless named.

1. `an investment keeps the amount it was created with, and answers the price worked out of it`
2. `the price of 1000 for 7.3 is answered with six decimals`
3. `a price sent on create and on update is ignored`
4. `an update of the quantity keeps the amount, and the price follows`
5. `an investment without an amount is refused, and an amount of zero is taken`
6. `list answers price and converted_price, and sorts by each` → `tests/unit/investments/investments.list.test.ts`
7. `without a default currency the price is still answered` → the same file
8. `import reads the amount and does not read a column of prices` →
   `tests/unit/investments/investments.import.test.ts`
9. `two rows that differ only in the amount are not duplicates` → the same file
10. `export writes the worked out price` → the same file
11. `a crypto investment keeps its amount and answers the price with eight decimals` →
    `tests/unit/crypto-investments/crypto-investments.crud.test.ts`
12. `import of crypto investments reads the amount and does not read a column of prices` →
    `tests/unit/crypto-investments/crypto-investments.import.test.ts`
13. `the migration removes price and adds transaction_id on both tables, and keeps the amounts` →
    `tests/unit/db/migrator.test.ts`

### 2. A trade made of a transaction

Owner: `tests/unit/transaction-links/transaction-links.trades.test.ts` (new).

14. `an investment made of a transaction of a broker account takes its date, currency, and broker, is a buy, and
the transaction is approved`
15. `defaults give the amount that is left without its sign, buy for money out and sell for money in`
16. `defaults give the quantity of the transaction, and the stock whose ticker is its asset`
17. `a transaction without a quantity or with an asset no stock has leaves them out`
18. `the date, currency, broker, and operation sent are replaced; the amount, the quantity, and the stock are kept`
19. `an investment and a commission add up to a trade with its fee`
20. `a sale adds its amount, a buy adds minus its amount`
21. `an investment of a transaction on an account of a bank is refused with the issue of the broker`
22. `a crypto investment takes the exchange of the account and the coin whose code is the asset`
23. `records list a trade with the ticker or the code as its label, and of gives the transaction of a trade`

### 3. Rules of a linked trade

Owner: `tests/unit/transaction-links/transaction-links.trades.test.ts`, unless named.

24. `an update of the date, currency, broker, or operation of a linked investment fails on that field`
25. `the amount, the quantity, the stock, and the description of a linked investment are updated`
26. `a changed amount makes the transaction pending, and approved when the records add up again`
27. `a batch update skips the locked fields of linked investments and answers how many`
28. `a linked crypto investment keeps its exchange and its operation`
29. `the filter Linked to a transaction keeps the investments with one, or without one` →
    `tests/unit/investments/investments.list.test.ts`
30. `the export of investments includes bank_description when asked` →
    `tests/unit/investments/investments.import.test.ts`

### 4. A transaction changes or goes away

Owner: `tests/unit/transaction-links/transaction-links.follow.test.ts`, unless named.

31. `a later import that changes the date of a transaction changes the date of its investment`
32. `the only investment of an approved transaction takes its new amount, and its price follows`
33. `a transaction moved to an account of another broker gives its investment that broker`
34. `a transaction whose amount changed its sign leaves the investment as it is, and is pending`
35. `deleting a transaction deletes its investments and crypto investments, and relations count them`
36. `the undo of a statement import deletes the trades of its transactions, and undoCounts names them` →
    `tests/unit/statement-imports/statement-imports.undo.test.ts`

### 5. Pages Investments and Crypto Investments

Owner: `tests/component/pages/InvestmentsPage.test.tsx`, unless named.

37. `Add has Quantity and Amount, shows the price worked out as they are typed, and sends no price`
38. `Edit opens with the amount of the investment`
39. `the table and the details show Price and Amount`
40. `the details of a linked investment show the section Transaction`
41. `Edit of a linked investment disables Date, Currency, Broker, and Operation under the notice`
42. `the filter Linked to a transaction is offered`
43. `Bulk Update reports the linked investments whose locked fields it skipped`
44. `Add of a crypto investment has Quantity and Amount and shows the price` →
    `tests/component/pages/CryptoInvestmentsPage.test.tsx`
45. `Edit of a linked crypto investment disables Date, Currency, Exchange, and Operation under the notice` → the
    same file

### 6. Reconciliation and Transactions

Owner: `tests/component/pages/ReconciliationPage.test.tsx`, unless named.

46. `New record offers Investment on an account of a broker, Crypto Investment on an account of an exchange, and
neither on an account of a bank`
47. `Investment opens the Add dialog with the defaults, with Date, Currency, Broker, and Operation disabled`
48. `an investment that approves the transaction opens the first row left and shows Transaction approved`
49. `Linked Records lists an investment with Edit and Delete, and it opens on Investments`
50. `the details of a transaction list a linked investment read only` →
    `tests/component/pages/TransactionsPage.test.tsx`
51. `deleting transactions with investments warns with their count` → the same file

### 7. The whole path and the release

52. `an investment added on the Investments page is listed with its amount and its worked out price` →
    `tests/e2e/app.spec.ts`, in place of the test of the computed proceeds

No tests:

- `electron/ipc/contract.ts`: no method changes; the suites of the contract cover the types.
- The gallery: the entries of the two dialogs take the amount.
- `docs/investments.md`, `docs/crypto-investments.md`, `docs/transaction-links.md`, `docs/import.md`,
  `docs/design/user-interface.md`, `electron/README.md`, the architecture map.
- The changelog and the version.

## Out of scope

- Statements of brokers and exchanges read as trades, proposals of trades, a stock or a coin added from a
  transaction (Release 7).
- Applying a split of a stock.
- Links in Export All and Import All.
- Tests for moving the data of a database of an earlier version, beyond the migration of the two tables.
