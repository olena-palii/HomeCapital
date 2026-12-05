Status: Approved (2026-12-05)

# Design: Crypto Investments

Status: Approved (2026-12-05)

## Problem

A purchase of crypto currency is recorded as a crypto transfer between an account of money and a crypto account, so
a statement line with an asset, a quantity, and a price needs two accounts and cannot become a plain transfer plus a
separate record, as a stock purchase does. Crypto bought and sold is recorded like an investment instead: one record
at a crypto exchange with the asset, the quantity, the price, and the currency, converted like every record of money.
Crypto accounts and crypto transfers go away.

## Public interface

### `CryptoInvestmentService` (`electron/services/crypto-investments.ts`), new

A `ConvertedService` shaped like `InvestmentService`: `get`, `list`, `create`, `update`, `delete`, `batchUpdate`,
`batchDelete`, `export`, `import`, `options`.

```ts
type CryptoInvestmentDto = {
  id: number;
  date: string;
  /** A crypto exchange of Banks & Brokers. */
  exchange_id: number;
  /** The crypto currency bought or sold. */
  asset_id: number;
  operation: 'buy' | 'sell';
  /** Greater than 0, up to 8 decimals. */
  quantity: number;
  /** 0 or greater, up to 8 decimals, in the original currency. */
  price: number;
  /** The proceeds: quantity × price rounded to cents, computed on every save. */
  original_amount: number;
  /** A currency of the catalog; never a crypto currency. */
  original_currency: string;
  description: string | null;
  created_at: number;
  updated_at: number | null;
  origin: Origin;
};

/** A listed crypto investment: with its converted proceeds and its price converted. */
type CryptoInvestmentListRow = CryptoInvestmentDto & ConvertedColumns & { converted_price: number | null };
type CryptoInvestmentSummary = { buy: ListSummary; sell: ListSummary };
```

- Written with `asset`: the id of a crypto currency or its code as typed, in any case. A code no crypto currency has
  adds one, with no name; a crypto investment that fails to save adds none. `original_amount` sent is ignored.
- `exchange_id` is an institution of kind `exchange`. An exchange with crypto investments keeps its kind, as a
  broker with investments does.
- `list` takes `asset?: string[]` (codes) and sorts by the columns of the list view and by `asset`; search is on the
  date, the proceeds, the code and the name of the crypto currency, and the description. Its summary has the totals of
  the matching buys and sells, as in Investments.
- `batchUpdate` takes `date`, `exchange_id`, `operation`, `original_currency`, `description`; any other field is
  rejected with `Batch update is not supported for <field> field`.
- `export` columns: `date`, `exchange`, `asset`, `operation`, `quantity`, `price`, `converted_price`,
  `original_amount`, `original_currency`, `amount`, `currency`, `description`. `exchange` is the name, `asset` the
  code.
- `import` reads `date`, `exchange`, `asset`, `operation`, `quantity`, `price`, `original_currency`, and optionally
  `description`; the exchange is found by name. The result also counts the crypto currencies added. Two crypto
  investments are the same when date, exchange, asset, operation, quantity and price (each to 8 decimals), original
  currency, and description match.
- `options('asset')` gives the codes of the crypto currencies of the stored crypto investments, A to Z, for the
  Assets filter; `options('exchange_id')` the ids of their exchanges.

Error modes:

| case                             | field                | message                                                 |
| -------------------------------- | -------------------- | ------------------------------------------------------- |
| no exchange, asset, qty, price   | the field            | `<Field> is required`                                   |
| institution is not an exchange   | `exchange_id`        | `Exchange must be a crypto exchange`                    |
| quantity not above 0             | `quantity`           | `Quantity must be greater than 0`                       |
| more than 8 decimals             | `quantity` / `price` | `Quantity must have 8 decimals or less` (and for Price) |
| invalid asset code               | `asset`              | `Invalid asset: <value>. Expected format: USDT`         |
| asset code of a catalog currency | `asset`              | `<CODE> code is taken by a regular currency`            |
| a crypto currency as currency    | `original_currency`  | the unknown-currency error of every converted record    |

### `CryptoCurrencyService`

- `name` is optional, up to 100 characters.
- `quantity` is the quantity of all buys less all sells of the crypto investments, over every exchange; with a year,
  of those dated up to its 31 December.
- A crypto currency with crypto investments is not deleted (`Crypto currencies with crypto investments cannot be
deleted.`) and keeps its code (`<CODE> has crypto investments`).
- `relations(id)` counts its crypto investments, through the foreign key of `crypto_investments.asset_id`; the
  same key keeps it on delete. A listed crypto currency has `crypto_investments`, the count.
- `withAsset` resolves the code a crypto investment is written with, as `StockService.withStock` does: a code adds
  a crypto currency without a name, removed again when the write fails. Import adds it through the `autoCreate` of
  the `asset_id` field. `choices` lists every crypto currency for the Asset suggestions.

### `InstitutionService`

The kind `exchange` is kept by crypto investments: `<name> has crypto investments, so it must stay a crypto
exchange.` Crypto accounts keep nothing.

### `AccountService`

`AccountType = 'account' | 'card'`. The type `crypto`, its errors, and `hasCrypto` are removed. An exchange has
accounts and cards of money, as a bank.

### `TransferService`

`TransferType = 'transfer' | 'atm' | 'fx'`. The crypto type, its rules, errors, `cryptoQuantities`, and the split
rule are removed. The amount of a side has any number of decimals and two amounts are the same to 2 decimals, as
before crypto transfers; every side is in a currency of the catalog, so every side is converted and counted in the
summary.

### `BalanceService`, `AccountRecordService`

The crypto account rules (`Balances are not kept for crypto accounts`, `<Records> are not kept for crypto accounts`)
are removed.

### `ConvertedService`, `Converter`

`unconvertedCodes` is removed: no converted table holds what has no rate.

### Fees (`fee-links.ts`, `FeeService`, `CommissionService`, `TaxService`)

- A new record table: `FEE_RECORD_COLUMNS.crypto_investments = 'crypto_investment_id'`, so a withholding commission
  or tax may be linked to a crypto investment, as to an investment.
- The listed `record` of a crypto investment is labelled `<CODE> Buy` or `<CODE> Sell`, as an investment is, with
  the date, the proceeds, and the currency as its part.
- A commission linked to a crypto investment keeps the `investment` value it was sent with; only a link to an
  investment or a dividend makes it one.
- The fees and the candidates of a crypto investment work as for an investment. Reports are not changed: they read
  no crypto investment.

### `DataTransferService`

The folder gets `crypto-investments.csv`, written and read after `crypto-currencies.csv` and the institutions, and
the fee link files carry the links to crypto investments, as `crypto_investments`.

### IPC

`window.api.cryptoInvestments` with the methods above that the page calls.

## Renderer

- **Menu**: a section Crypto after Investments: Crypto Investments (`ChartNoAxesCombined`) and Crypto Currencies
  (`Bitcoin`), which leaves Rates.
- **Crypto Investments**, a page like Investments: columns Date, Exchange (hidden by default), Asset, Operation,
  Quantity, Price, Proceeds, Ccy, Description; Quantity and Price show 2 decimals in the table and every significant
  decimal in the details. Total Buy and Total Sold. Filters Months, Operation, Exchange, Assets, Original Amount,
  Original Currency. Bulk update Date, Exchange, Operation, Original Currency, Description. Add / Edit: Date,
  Exchange (exchanges with crypto investments first), Asset (a text field with the crypto currencies as
  suggestions, each with its name after its code), Operation, Quantity, Price, Original Currency, Description. The
  import maps `Asset Type` to Asset. Details end with Fees.
- **Crypto Currencies**: the name is optional; Quantity is of the crypto investments; related records are crypto
  investments and open Crypto Investments with the Assets filter set.
- **Accounts, Balances, Transfers, transfer dialog, Institutions**: no crypto type, crypto filter option, crypto
  card, or crypto quantity.
- **Commissions, Taxes**: a crypto investment among the records a fee is for.
- **Stocks**: Add / Edit and Details name the ticker Ticker Symbol.
- **Gallery**: the crypto transfer cards and dialog are removed.

## Data model

New table `crypto_investments` (`convertibleTable`), with `crypto_investments_converted` and the view
`crypto_investments_list` (adds `converted_price`):

| column      | type    | notes                               |
| ----------- | ------- | ----------------------------------- |
| exchange_id | integer | not null, FK `institutions.id`      |
| asset_id    | integer | not null, FK `crypto_currencies.id` |
| operation   | text    | `buy` / `sell`, not null            |
| quantity    | real    | not null                            |
| price       | real    | not null                            |
| description | text    |                                     |

Changed:

- `crypto_currencies.name` becomes nullable.
- `crypto_currencies_list.quantity` is worked out from `crypto_investments`.
- `commissions` and `taxes` get `crypto_investment_id`, FK `crypto_investments.id` on delete set null.
- `accountTypes` and `transferTypes` lose `crypto` (text enums: no SQL change).
- `transfer_sides.original_currency` references `currencies.code` again.

Migration `0029_crypto_investments.sql`, generated by drizzle-kit and edited by hand: the views over a rebuilt table
are dropped first and created again after, the converted rows of the sides are kept, and the two new fee columns get
`ON DELETE set null`. Crypto data is not carried over: transfers with a side in a crypto currency are deleted and
crypto accounts become accounts, so the new foreign key of the sides holds.

## Module shape

- `electron/services/crypto-investments.ts` — `CryptoInvestmentService`, a new domain.
- `electron/db/schema/cryptoInvestments.ts` — table, converted table, list view.
- `src/pages/CryptoInvestmentsPage.tsx` — the page.
- Crypto code is removed from `transfers.ts`, `transfer-sides.ts`, `accounts.ts`, `balances.ts`,
  `record-accounts.ts`, `core/converted.ts`, `core/converter.ts`, and their pages.

## Architecture map

`CryptoInvestmentService` joins the records group of `docs/architecture/grand-capital.c4`, next to
`InvestmentService`, pointing at institutions and crypto currencies; `CryptoCurrencyService` no longer depends on
transfers.

## Boundaries

- A convertible table: `convertibleTable` + `convertedTable` + view, a `ConvertedService`, passed to `YearService`
  and `RateService.addRecordsSource` in `createServices`.
- The asset is a `ForeignIdField` with `autoCreate`; the lookup and the auto-creation stay in `ForeignFields`.
- A crypto investment never knows its fees: the link lives in `commissions` and `taxes`, read through `FeeService`.
- Report services do not read `crypto_investments`.
