# Design: Investment Amounts

Status: Approved (2026-12-07)

## Problem

An investment and a crypto investment keep a quantity and a price, and the app works their amount out of the two.
The amount that was really paid is lost to rounding, a split of a stock would change it, and a trade cannot be made
of a transaction, whose amount it has to add up to. A trade needs to keep the amount paid, have its price worked
out, and be made of a transaction as any other record.

## Stages

One stage: storage, services, and pages. No prototype: the dialogs, the sections, and the menu New record are those
of Transaction Links.

## Examples

| Trade                                    | Stored                        | Price shown  |
| ---------------------------------------- | ----------------------------- | ------------ |
| buy 7.3 of ACME for `1000.00 USD`        | quantity `7.3`, amount `1000` | `136.986301` |
| sell 2 of ACME for `301.50 USD`          | quantity `2`, amount `301.5`  | `150.75`     |
| the stock is split 1 to 10 after the buy | quantity `73`, amount `1000`  | `13.69863`   |

| Transaction on an account of a broker | Records made of it                          | Adds up    |
| ------------------------------------- | ------------------------------------------- | ---------- |
| `-1000.00 USD`, asset ACME, 7.3       | investment buy `1000.00`                    | `-1000.00` |
| `-1002.00 USD` trade with its fee     | investment buy `1000.00`, commission `2.00` | `-1002.00` |
| `+301.50 USD`, asset ACME, 2          | investment sell `301.50`                    | `+301.50`  |

## Public interface

### Amount and price of a trade

For `InvestmentService` and `CryptoInvestmentService` alike:

- `original_amount` is a field: required, zero or more, two decimals. It is the money paid for a buy or received
  for a sale, without the commission.
- `price` is not a field and is not stored. Every read answers `price`: `original_amount / quantity`, rounded to
  the decimals of the table (6 for stocks, 8 for coins). `converted_price` stays: the converted amount divided by
  the quantity.
- `create` and `update` take `quantity` and `original_amount`. A `price` sent is ignored.
- `list` sorts by `price` and by `converted_price`; with no default currency `price` is still answered.
- Duplicates of an import are found by `date`, the broker or the exchange, the stock or the coin, `operation`,
  `quantity`, `original_amount`, `original_currency`, and `description`.
- Import reads `original_amount`; a column of prices is not a field and is not read. A row without an amount fails
  as a row without any required value does.
- Export keeps its columns; `price` is the worked out one.
- The summary of buys and sales is unchanged: it sums the amounts.

`proceeds` and `proceedsOf` of `electron/services/trades.ts` are removed; `priceOf(amount, quantity, decimals)`
takes their place.

### A trade made of a transaction

`LinkTable` gains `'investments'` and `'crypto_investments'`. `TransactionLinkService` keeps its four methods;
what they do for the two tables:

- **`defaults(transactionId, table)`** answers:
  - `date`, `original_currency` of the transaction;
  - `broker_id` (investments) or `exchange_id` (crypto investments): the institution of the account of the
    transaction;
  - `operation`: `buy` when what is left of the transaction is below zero, `sell` otherwise;
  - `original_amount`: what is left, without its sign;
  - `quantity`: `bank_quantity` of the transaction without its sign, when it has one;
  - `stock`: the ticker of the stock whose ticker is `bank_asset`, when there is one; `asset`: the code of the coin
    whose code is `bank_asset`, when there is one. Otherwise the value is left out.
- **`create(transactionId, table, input)`** replaces the date, the currency, the broker or the exchange, and the
  operation of the input with those above, and keeps the rest. An account of an institution of another kind
  answers the issue the service of the table has today for its broker or its exchange (`Broker must be a
broker`).
- **`records`** lists a trade with the ticker of its stock or the code of its coin as its label.
- **`of('investments' | 'crypto_investments', id)`** answers the transaction of a trade.

A buy adds minus its amount to its transaction, a sale adds its amount.

Rules of a linked trade, in the service of its table:

- Locked: `date`, `original_currency`, `broker_id` or `exchange_id`, and `operation`. An update that changes one
  fails on that field with `Follows the linked transaction`.
- `original_amount`, `quantity`, the stock or the coin, and `description` are updated as on any trade.
- A batch update skips the locked fields of linked trades and answers `locked`.
- `transaction_id` is set by `create` alone and is never changed.
- The filter `transaction: boolean` keeps the trades with a transaction, or without one.
- The export may include `bank_description`.

A transaction changes or goes away, as for every linked record:

- deleted, alone, in a batch, or by the undo of a statement import: its trades are deleted with it, and the
  warning counts them per table;
- changed by a later import: its trades take the new date and currency, and the institution of the new account; the
  only record of a transaction that was approved takes the new amount. A trade does not change its operation: when
  the sign of the amount changed, the transaction is pending.

### Pages

**Investments** and **Crypto Investments:**

- Add and Edit have Quantity and Amount. Price is shown under them, worked out as they are typed, and is not a
  field. Required: the broker or the exchange, the stock or the coin, the operation, the quantity, the amount.
- The table and the details keep the columns Price and Amount.
- The details get the section Transaction with Open transaction; the filter Linked to a transaction; Add and Edit
  of a linked trade disable Date, Currency, Broker or Exchange, and Operation under the notice
  `Date, Currency, Broker, and Operation follow the linked transaction.` (`Exchange` on Crypto Investments);
  Bulk Update reports the linked trades it skipped.

**Reconciliation:**

- New record offers Investment when the account of the transaction is of a broker, and Crypto Investment when it
  is of an exchange, after the six of today.
- Linked Records lists trades with Edit and Delete, each opening on its page.

**Transactions:** Linked Records lists trades, read only; the warning of a delete counts them.

## Data model

Changed tables `investments` and `crypto_investments`:

| column         | type    | notes                                                                                     |
| -------------- | ------- | ----------------------------------------------------------------------------------------- |
| price          |         | removed                                                                                   |
| transaction_id | INTEGER | null; references `transactions.id` with no action on delete; indexed as on the six tables |

`original_amount` stays as it is; the rows of today keep the amount the app worked out for them.

Changed views `investments_list` and `crypto_investments_list`: gain `price` (`original_amount / quantity`) and
`transaction_id`.

Changed view `transaction_records`: two more parts, `investments` and `crypto_investments`, with `adds` minus the
amount for a buy and the amount for a sale.

One migration for the release.

## Module shape

- `electron/services/investments.ts`, `electron/services/crypto-investments.ts`: the amount as a field, the price
  worked out, the lock of a linked trade.
- `electron/services/trades.ts`: `priceOf`; what the two services share of the lock.
- `electron/services/core/converted.ts`: the locked fields of a table are its own list, so a table without an
  account names its broker and operation.
- `electron/services/transaction-links.ts`: the two tables in `defaults`, `create`, `follow`, the labels, and the
  delete of records.
- `electron/db/schema/`: `investments.ts`, `cryptoInvestments.ts`, `transactionRecords.ts`, `enums.ts`
  (`linkTables`).
- `src/pages/InvestmentsPage.tsx`, `src/pages/CryptoInvestmentsPage.tsx`: the form, the section Transaction, the
  filter, the locked fields.
- `src/pages/ReconciliationPage.tsx`: the two entries of New record and their dialogs.
- No new domain, no new IPC method.

## Boundaries

From `electron/README.md`:

- A record made of a transaction gets `transaction_id` only through `TransactionLinkService.create`, which writes
  through the service of the table; the two services follow this rule as the six do.
- `TransactionService` does not know the tables of records: it tells its listeners, and `TransactionLinkService`
  deletes and changes the trades.
- The status of a transaction is never stored: the two parts of `transaction_records` are all the status needs.
- Tests go through the services of `createServices`.

From `src/README.md`: pages talk to `window.api` alone; the dialogs of the two pages are reused by Reconciliation
through their exported configs, as the six are.

New rule: the price of a trade is never stored and never written; it is read from the list view or worked out by
`priceOf`.

Not in this release: statements of brokers and exchanges read as trades, proposals of trades, a ticker or a coin
added from a transaction (Release 7); applying a split of a stock.
