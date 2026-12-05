# Design — Transactions

Status: Approved (2026-12-02)

## Problem

The history of the app is typed by hand or imported record by record, so nothing proves that every operation of a
bank or broker account is in it. The user needs every operation of a statement stored as the institution wrote it,
on its account, and browsed in one place. This release only stores and browses: nothing links a transaction to a
record yet ([Release 1: Transactions](../md/01-transactions.md)).

## Terms

A **transaction** is one movement of money on an account, as the file has it; it is evidence and is never edited.
A **statement** is a period of an account that was imported; it only says which periods are covered, and no
transaction points at it. A **statement import** reads a file of an institution; an **own file** is a file the app
exported.

## Public interface

### `TransactionService` (`electron/services/transactions.ts`)

Extends `ConvertedService`. Listed in `methods`: `list`, `importStatement`, `statementDates`, `export`, `batchDelete`, `describe`,
`filledColumns`, `options`, `originalCurrencies`. `filledColumns`, which every list service has, gives the
columns with a value in at least one transaction the filters and the search match, for Columns with data. `create`, `update`, `batchUpdate`, and `import` are not listed: a transaction comes
only from an import, and `import` reads own files for the import of all data.

`importStatement(data: string[][], options: StatementImportOptions): StatementImportResult`

```ts
type StatementImportOptions = ImportOptions & {
  institution_id: number;
  /** The one account of the file; without it the rows name their account in `account_number`. */
  account_id?: number;
  file_name: string;
  /** The period the statement was made for; a side left out is the earliest or the latest date of the rows. */
  period?: { from?: string; to?: string };
  /** What to do with account numbers no account has. Default `report`. */
  unknownAccounts?: 'report' | 'create';
};

type StatementImportResult = ImportResult & {
  /** Stored operations whose values other than the status the file changed. */
  changed: number;
  /** The file's header, then each such row; empty when none. */
  changedRows: string[][];
  accountsCreated: number;
  /** Set when nothing was stored because numbers match no account: the file column and its distinct values in file order. */
  unknownAccounts?: { column: string; values: string[] };
};
```

- It is the import every service has, with what a statement adds before and after it: the account of each row
  from the options, the statements, and the extra counts. Reading the header, the formats, the
  validation of rows, and the duplicate and error tables are those of `ImportService.importRows`; only `write` is
  overridden, for the duplicate and change rules below.
- The whole import is one database transaction: created accounts, transactions, and statements are kept together
  or not at all. `updated` counts the operations of which only the status changed.
- Import fields. Required: `date`, `amount`; `account_number` when `account_id` is not given. Optional: `time`,
  `currency`, and every `bank_*` column of the table, of an institution of any kind.
- `time`: from its own column, or else from the date cell when it has a time (`24.12.2025 17:44:31`), stored as
  `HH:mm:ss`. `formats.ts` gets `readTime`, next to `readDate`.
- `bank_counterparty_amount` takes `3762,00 USD` as the amount and `bank_counterparty_currency`;
  `bank_external_commission` keeps `17,67 USD, 4,06 USD` as text. `bank_commission_amount` takes
  `5,00 USD` as the amount and `bank_commission_currency`; without a currency it keeps none, and the page shows the
  currency of the transaction.
- Account by `account_id`: an account of the institution, active or closed; otherwise the import is rejected under
  `account_id`.
- Without `account_id` and without a column mapped to `account_number`, the import is rejected under `account_id`
  with `An account or an account number column is required`.
- Account by `account_number`: the last four digits of the cell are matched to `last_four` of the accounts of the
  institution. A cell with fewer than four digits fails its row with `Account number needs four digits`; a number
  two accounts share fails its rows with `Several accounts end with 1234`.
- Numbers no account has: with `report`, nothing is stored and the result has `unknownAccounts` with every count
  at 0. With `create`, one account per number is added through `AccountService.createImported`: name `Imported`,
  `last_four`, type `account`, status `active`, the currency of its rows when they share one, multi-currency
  otherwise. An account is kept only for a number with at least one stored row; `accountsCreated` counts the kept
  ones.
- Currency: a row without one takes the currency of its account; on a multi-currency account it fails with
  `Currency is required`. A row in another currency than its account fails with the message of Balances. The code
  is one of the catalog.
- Period: a given side that is not a `YYYY-MM-DD` date rejects the import under `period` with
  `Period must be YYYY-MM-DD dates`, and a start after the end with `Statement To must not be before Statement From`.
- Period: a given side that leaves a row of the file outside rejects the import under `period` with
  `Period must include every transaction of the file`.
- Statements: for each account with a row read (imported, duplicate, updated, or changed) one statement with
  `file_name` and the period, unless a statement of that account already covers the whole period.

`statementDates(data: string[][], options: ImportOptions): { dateFormat: string; from: string; to: string } | null`

- The date format the import would read the file with (the given one, or guessed by the guesser of the import)
  and the earliest and the latest date of its rows; `null` when no row has a date that reads. It writes nothing.
  The wizard fills the period with it.

Duplicates (override of `write`):

- A row with a `bank_transaction_id` is the stored transaction of the same account, id, and currency. Only the
  values the row gives are compared and written: a value the file does not give never differs and is never erased.
  Nothing differs: a duplicate. Only `bank_status` and values the stored transaction lacks differ: they are written,
  counted in `updated`. Any other value differs from a stored one: the values that differ are written, counted in
  `changed`, and listed in `changedRows`. Rows of one file that share the key, and a row whose key several stored
  transactions share, are counted as rows without an id.
- A row without one is the copy of a stored transaction with the same account, date, time when both have one,
  amount, currency, and `bank_description`; rows are paired as `ConvertedService.pairWithStored` pairs them, so three
  equal rows with two stored add one. A copy that gives values its transaction lacks, and no value other than a stored
  one, fills them, counted in `updated`; any other copy is a duplicate.
- `bank_reference`, `bank_status`, and `bank_direction` are never part of a key.

`list(options)`:

- Rows carry the account columns of Balances (`institution_*`, `account_name`, `account_type`, `last_four`,
  `account_currency`, `account_status`) and, with a default `currency`, the converted columns.
- Filters: the date range of the year, `account_id`, `institution_id`, `account_type`, `original_currency`,
  `amount_range` on the original amount without its sign, `flow?: ('in' | 'out')[]` by the sign of the amount,
  `bank_status?: string[]`.
- Search matches every text column and the names of the institution and the account.
- Default sort: date, then time, newest first; a transaction without a time comes after those of its day with one.
- Summary `{ in, out, net }` in the chosen default currency.
- `options('bank_status')` and `options('account_id')` give the values the stored transactions have.

`export` writes every stored column, the account as Balances writes it (`institution`, `account_type`, `account`,
`last_four`). `import` reads that file back: the account by `AccountService.lookup`,
the duplicate rules above, no statements, no accounts created.

`batchDelete` deletes transactions; statements stay as they are.

### `StatementService` (`electron/services/statements.ts`)

Extends `ImportService`. Not listed in `methods`: this release has no list of statements.

- `record(accountId, period, fileName): void` — adds a statement unless one of that account covers the period.
- `import`, `export`, `batchDelete`, `describe` — for the export and import of all data; a file names the account
  as Balances does. A statement equal to a stored one in every value is a duplicate.

### `AccountService`

- `relations(id)` also counts transactions with their currencies, by the foreign key: an account with
  transactions is not deleted, does not move to another institution, and takes no currency while they are in
  another one. Statements are deleted with their account.
- `createImported` is used as it is.

### Export and import of all data

`DATA_TRANSFER_TABLES` gets `statements` and `transactions` after `accounts`, with the files `statements.csv` and
`transactions.csv`.

### Renderer

- **Menu:** a section `STATEMENTS` above `EXPENSES` with the item Transactions (`data/transactions`, icon
  `ScrollText`). The page depends on the year, as record pages do. The app opens on Transactions.
- **`TransactionsPage`:** a data page without Add, Edit, and Bulk Update. Columns: Date, Account, Amount, Currency,
  Description; Amount and Currency follow the amounts toggle, converted or as entered with the sign. Every other
  field is a column hidden until ticked in Columns, in this order: Date, Time, Account, Transaction Type,
  Direction, Asset, Quantity, Price, Amount, Currency, Bank Original Amount, Bank Original Currency, Exchange Rate,
  Balance After, Description, Transaction ID, Variable Symbol, Constant Symbol, Specific Symbol, Reference, Status, Bank Category, Commission Amount, Commission
  Currency, Commission Type, Commission Description, Counterparty Amount, Counterparty Currency, Counterparty, Counterparty Account,
  External Commission. Filters: Institutions, Account Type, Accounts, Flow (Money In, Money Out), Original Amount,
  Original Currency, Status. Total: Money In, Money Out. Details: every field that has a value, in the order of the columns,
  with the amount and currency as entered. Actions: Import CSV, Export CSV, Delete of the selected.
- **Import wizard**, the existing one with what a statement adds:
  - Map: the modes Bank, Broker, and Crypto, each with the sections Account, Main, and Other. Account has
    `Institution`, required and set by hand only from the institutions of the mode (banks, brokers, or crypto
    exchanges); `Account`, set by hand from every account of the institution; and `Account Number` from a column. One of the last two is needed: "Please map account
    through Account or Account Number". Main is Date, Time, Amount, Currency, and Description in Bank, with
    Direction, Asset, Quantity, and Price in Broker and Crypto. Other has every other field, in the order of the
    table. A column named Stock Ticker Symbol, Ticker, Symbol, or Asset Type is mapped to Asset. A column named MCC is mapped to Bank Category. A column named Variabilní symbol or VS, Konstantní symbol or KS, and
    Specifický symbol or SS is mapped to Variable Symbol, Constant Symbol, and Specific Symbol. A column named Charges or Charge Bearer is mapped to
    Commission Type. A column named Balance is mapped to Balance After. Map names Time "Time (if separate)": a time in the date cell is read without it. A file with money
    out and money in in two columns is imported twice, each time with one of them as `Amount`, the sign rule, and
    a filter.
  - Confirm: `Statement From` and `Statement To`, side by side, filled from `statementDates` with the dates of the first and the last
    transaction; the user widens them.
  - A result with `unknownAccounts` returns the wizard to Confirm with the question of
    [Release 1](../md/01-transactions.md#import): the column, the first 5 values, `...` and the count of the rest,
    **Create accounts** (the import runs again with `create`) and **Cancel**.
  - Result: the lines Updated, Changed, and Accounts created when above 0, and a download of the changed rows.
- `ImportWizard` stays unaware of the app: it gets an optional question in the outcome of `onImport`, optional
  extra fields of the Confirm step, and optional extra counts and downloads of the result. `docs/design/
user-interface.md` gets 5.19 Transactions, the menu section, and these parts of 4.5.

## Data model

Migration `0029_transactions.sql`, the one migration of the release.

`statements` (`baseTable`; `created_at` is the import date):

| column        | type    | notes                                                    |
| ------------- | ------- | -------------------------------------------------------- |
| `account_id`  | INTEGER | not null, references `accounts.id` `ON DELETE CASCADE`   |
| `file_name`   | TEXT    | not null                                                 |
| `period_from` | TEXT    | not null, `YYYY-MM-DD`                                   |
| `period_to`   | TEXT    | not null, `YYYY-MM-DD`, not before `period_from` (check) |

`transactions` (`convertibleTable`: `date`, `original_amount` signed, `original_currency`). Every value the app
takes from the file as the institution wrote it has the prefix `bank_`, so a value the app works out later (its
own balance after) never shares a name with it:

| column                        | type    | notes                                                                 |
| ----------------------------- | ------- | --------------------------------------------------------------------- |
| `original_currency`           | TEXT    | not null, a code of the catalog                                       |
| `account_id`                  | INTEGER | not null, references `accounts.id`; no `ON DELETE`                    |
| `time`                        | TEXT    | `HH:mm:ss`                                                            |
| `bank_description`            | TEXT    |                                                                       |
| `bank_transaction_id`         | TEXT    |                                                                       |
| `bank_variable_symbol`        | TEXT    | the variabilní symbol of a Czech bank, leading zeros kept             |
| `bank_constant_symbol`        | TEXT    | the konstantní symbol                                                 |
| `bank_specific_symbol`        | TEXT    | the specifický symbol                                                 |
| `bank_reference`              | TEXT    |                                                                       |
| `bank_status`                 | TEXT    | as the file has it                                                    |
| `bank_direction`              | TEXT    | as the file has it                                                    |
| `bank_transaction_type`       | TEXT    | the type the bank gives: deposit, tax, top-up                         |
| `bank_counterparty`           | TEXT    |                                                                       |
| `bank_counterparty_account`   | TEXT    |                                                                       |
| `bank_original_amount`        | REAL    | the amount in the currency of the purchase or the payment, signed     |
| `bank_original_currency`      | TEXT    | set with `bank_original_amount` (check)                               |
| `bank_exchange_rate`          | REAL    | the rate the bank converted at                                        |
| `bank_balance_after`          | REAL    |                                                                       |
| `bank_category`               | TEXT    | an MCC or a category: food, services                                  |
| `bank_commission_amount`      | REAL    |                                                                       |
| `bank_commission_currency`    | TEXT    | null when the file gives none; needs `bank_commission_amount` (check) |
| `bank_commission_type`        | TEXT    | who pays the fees, as written: OUR, SHA, or BEN                       |
| `bank_commission_description` | TEXT    |                                                                       |
| `bank_counterparty_amount`    | REAL    | what the counterparty sent                                            |
| `bank_counterparty_currency`  | TEXT    | set with `bank_counterparty_amount` (check)                           |
| `bank_external_commission`    | TEXT    | what the banks on the way took, as the file writes it                 |
| `bank_asset`                  | TEXT    |                                                                       |
| `bank_quantity`               | REAL    |                                                                       |
| `bank_price`                  | REAL    |                                                                       |

Indexes: `(account_id, bank_transaction_id)` and `(account_id, date)`. `transactions_converted` by
`convertedTable`; the view `transactions_list` joins the converted amounts, the account, and its institution, as
`balances_list` does.

Every column without a note is nullable.

## Module shape

- `electron/db/schema/statements.ts`, `transactions.ts` (new) — the tables and the view.
- `electron/services/transactions.ts` (new) — `TransactionService`: the fields, the account of a row, the
  duplicate and change rules, `importStatement`, the list.
- `electron/services/statements.ts` (new) — `StatementService`.
- `electron/services/core/formats.ts` — `readTime`.
- `electron/services/record-accounts.ts` — the list columns, the filters, the sort, the search, and the file
  columns of an account are used by `TransactionService` as functions; transactions do not extend
  `AccountRecordService`.
- `electron/services/services.ts` — builds both services; transactions join `YearService` and the records sources
  of `RateService` as every convertible table.
- `electron/services/data-transfer.ts`, `electron/ipc/contract.ts` — the two tables and the listed methods.
- `src/pages/TransactionsPage.tsx` (new), `src/layout/menu.ts`.
- `src/components/data/import/` — the question, the extra fields of Confirm, the extra lines of the result; the
  gallery shows each new state.

No new domain folder.

## Boundaries

- `electron/README.md`: services never touch SQL; the join of a transaction with its account is the view. Fields
  only describe a value: the match of an account number, the currency of an account, and the lookup of a stored
  operation live in the service.
- A convertible table is passed to `YearService` and `RateService` in `createServices`.
- `AccountService` knows neither table: related records and what keeps an account come from the foreign keys.
- User actions are logged in `registerHandlers`; `importStatement` logs the counts and the created accounts as
  `import` does.
- `src/README.md`: `components/` knows nothing about the app, so the wizard takes the question and the extra
  parts as props; `csv/` stays pure and is not changed.
- New rule: a transaction is written only by `TransactionService` imports, and no other service writes or links it
  in this release. `statements` are written only through `StatementService`.
- One migration per release.
