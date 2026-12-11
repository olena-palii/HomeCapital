# Design: Bank Dates

Status: Approved (2026-12-09)

## Problem

A transaction is dated in UTC, so an operation near midnight of a bank in another zone falls on another day, and at
the turn of a year into another year: the balance of an account at the end of a year differs from its statement.
A statement without times has no order besides the id of a row, and records made of transactions are listed in the
order they were made, not the order of the statement.

## Examples

A format with the zone `Europe/Prague`:

| In the file        | `date`       | `time`     | `utc_datetime`         |
| ------------------ | ------------ | ---------- | ---------------------- |
| `2027-01-01 00:30` | `2027-01-01` | `00:30:00` | `2026-12-31T23:30:00Z` |
| `2026-07-15 14:30` | `2026-07-15` | `14:30:00` | `2026-07-15T12:30:00Z` |
| `2026-07-15`       | `2026-07-15` | none       | none                   |

The first row belongs to 2027: its year, its rate, the balance of its account, and every record made of it.

A file whose rows are written newest first, with the order `Auto`:

| Row of the file | `date`       | `statement_position` |
| --------------- | ------------ | -------------------- |
| 1               | `2026-07-16` | 3                    |
| 2               | `2026-07-15` | 2                    |
| 3               | `2026-07-15` | 1                    |

## Public interface

### Dates of a transaction

- `date` and `time` of a transaction are what the file wrote, in the zone of its format: the date of the bank.
  Every reader of the date reads it: the year, the rate, the reports, the balance of an account, the period of a
  statement, the duplicates, and the date of a record made of it.
- `TransactionDto` loses `bank_date` and `bank_time`, and gains:
  - `utc_datetime: string | null`: the moment of a row with a time, read in the zone of the import, as
    `YYYY-MM-DDTHH:mm:ssZ`; none for a row without a time and for a row of an own file;
  - `statement_position: number | null`: the place of the row in the file that created the transaction, counted from
    the oldest row, 1 first; none for a row of an own file;
  - `sequence: number`: the place of the transaction among all transactions, oldest first, from 1 to the count of
    transactions, stored in `transaction_order` and worked out again in the database transaction of every write
    that can move a transaction.
- `utc_datetime`, `statement_position`, and `sequence` are not columns of a file: no import reads them, and neither
  Export All nor the export of the page writes them.
- `sequence` orders by `date`, `utc_datetime` (a transaction without one first), the start of the period of the
  statement that created it, the id of that statement, `statement_position`, and the id of the transaction.
- The writes that work `sequence` out again, once per call at its end: `TransactionService.importStatement`,
  `import` (an own file, now one database transaction), `revert`, `delete`, and `batchDelete`, and
  `StatementImportService.updatePeriod` and `batchDelete`.

### Order of a statement

- `StatementStep` gains `positions: number[]`: the number of each of its rows in the file, 1 for the first row
  after the header. A row two steps take has the same number in both.
- `StatementImportOptions` gains `row_order?: 'auto' | 'oldest-first' | 'newest-first'`, default `auto`.
  - `oldest-first`: `statement_position` is the number of the row.
  - `newest-first`: the rows are counted from the last one.
  - `auto`: `oldest-first` when the date of the first row of the file is before the date of its last row,
    `newest-first` otherwise, also when they are equal.
- A later import of a stored transaction keeps its `statement_position`, and the statement that created it keeps it
  in `sequence`.

### Statement formats

- `StatementFormat` gains `row_order: 'auto' | 'oldest-first' | 'newest-first'`, default `auto`. `create` and
  `update` refuse another value on the field `row_order`.
- The file of formats keeps `row_order`; a format of a file without one is read as `auto`.

### Checks of a date

- A transaction with a time: `utc_datetime` is not after the current moment.
- A transaction without a time: `date` is not after today of the computer plus one day.
- A record made of a transaction (through `TransactionLinkService` and its `follow`) is not checked against today:
  its date is the date of the transaction.
- A record or a transfer the user types: as today, `date` is not after today of the computer.
- `notBefore` is unchanged.

### Order of records

- Expenses, incomes, taxes, commissions, dividends, sides of transfers, investments, and crypto investments gain
  `transaction_sequence: number | null` in their list: the `sequence` of their transaction; none for one typed by
  hand.
- Their default sort is `date`, then `transaction_sequence`, then `id`, newest first. A record typed by hand follows
  the records of transactions of its day.
- Transactions sort by `sequence`, newest first.

### Rules

- The condition field `bank_date` (Bank Date) is removed; `date` reads the date of the bank.

### Pages

- **Wizard of statements, step Format, and the format editor:** the field Row Order, `Auto`, `Oldest first`,
  `Newest first`, next to Time zone. Save format and Update on Result store it.
- **Transactions and Reconciliation:** the columns Date and Time are those of the bank; the columns Bank Date and
  Bank Time are removed. The details list UTC Date Time among the bank fields when the transaction has one.
- **Reconciliation:** the tab Pending sorts by `sequence`, oldest first; Approved and Ignored keep `status_at`,
  newest first.

## Data model

Changed table `transactions`:

| column             | type    | notes                                       |
| ------------------ | ------- | ------------------------------------------- |
| date               | TEXT    | not null; `YYYY-MM-DD` as the file wrote it |
| time               | TEXT    | null; `HH:mm:ss` as the file wrote it       |
| utc_datetime       | TEXT    | null; `YYYY-MM-DDTHH:mm:ssZ`                |
| statement_position | INTEGER | null                                        |
| bank_date          |         | removed                                     |
| bank_time          |         | removed                                     |

The index `transactions_account_bank_date` becomes `transactions_account_date` on `account_id` and `date`.

Changed table `statement_formats`:

| column    | type | notes                      |
| --------- | ---- | -------------------------- |
| row_order | TEXT | not null, default `'auto'` |

New table `transaction_order`:

| column         | type    | notes                                  |
| -------------- | ------- | -------------------------------------- |
| transaction_id | INTEGER | primary key; the transaction           |
| sequence       | INTEGER | not null, unique index; 1 to the count |

It is filled by `row_number()` over the order of `sequence`, with the statement that created each transaction from
`statement_transactions` (`operation = 'created'`) and `statements`: every row is deleted and inserted again.
`transactions_list` gains `utc_datetime`, `statement_position`, and `sequence` by a join on `transaction_id`, and
`direction`, `in` for an amount of 0 or more and `out` for less, which the summary of the list groups by;
`transactions_ordered` is the table `transactions` with `sequence`; the list views of the eight record tables gain
`transaction_sequence` by a left join on `transaction_id`.

One migration for the release, without moving data: the database is filled again from statements, and a dev
database that ran it must be created again. The migration fills `transaction_order` with the same `row_number()`, so
a database migrated with transactions, as a restored backup, lists all of them.

## Module shape

- `electron/db/schema/transactions.ts`: the columns, the index, `transactions_list`, `transactions_ordered`.
- `electron/db/schema/transactionOrder.ts`: the table `transaction_order`.
- `electron/db/transaction-order.ts`: `TransactionOrder`, the only writer of `transaction_order`: `moving(work)`
  runs a write in a database transaction and works the order out again at the end of the outermost call.
- `electron/db/schema/baseConverted.ts`: `convertedView` of a table with `transaction_id` joins `transaction_order`;
  the views of transfers, investments, and crypto investments join it the same way.
- `electron/db/schema/statementFormats.ts`, `electron/services/statement-formats.ts`: `row_order`.
- `electron/services/transactions.ts`: `completeRows` keeps `date` and `time` and works out `utc_datetime` with
  `toUtc`; the positions and the order of an import; the duplicates by `date` and `time`; the checks of a date; the
  default sort.
- `electron/services/core/converted.ts`: no check against today for a record with `transaction_id`; the default sort
  of record services.
- `electron/services/core/fields.ts`: `DateField.noFuture` takes the days allowed after today.
- `electron/services/account-balances.ts`, `rule-conditions.ts`, `statement-imports.ts`, `data-transfer.ts`:
  `bank_date` and `bank_time` become `date` and `time`.
- `electron/services/transactions.ts`, `statement-imports.ts`: the writes that move transactions run in
  `TransactionOrder.moving`; `createServices` gives both services one `TransactionOrder`.
- `src/csv/format.ts`: `applyFormat` gives the positions of the rows of each step.
- `src/components/data/import/`: Row Order in `FormatSetupStep`, `FormatEditor`, `StatementWizard`.
- `src/pages/`: `TransactionsPage`, `ReconciliationPage`, `StatementFormatsPage`.
- No new domain.

## Architecture map

None: `TransactionOrder` is a module of `db/`, as the repositories are, and no dependency between the modules of
the map is added.

## Boundaries

From `electron/README.md`:

- A transaction is written only by the imports of `TransactionService`; `utc_datetime` and `statement_position` are
  worked out there, once, when a row is read, and never written again.
- Joins live in SQL views. The order of transactions is stored in the table `transaction_order`, written only by
  `TransactionOrder`, the only place it is worked out, in the database transaction of every write that can move a
  transaction; `transactions_list`, `transactions_ordered`, and the list views of records join the table.
- What an account held on a day is answered only by `AccountBalanceService`, now by `date`.
- Tests go through the services of `createServices`.

From `src/README.md`: `src/csv/` stays pure; the wizard and the editor get the formats through `window.api`.

Changed rule, replacing "`date` and `time` of a transaction are UTC": `date` and `time` of a transaction are those
of the bank, as the file wrote them, and every reader of the date reads them. The only moment in UTC is
`utc_datetime`, which is read for order and for matching, never for a day or a year.

Not in this release: matching the two sides of a transfer by `utc_datetime` (its own release); a zone per account; showing dates in a zone of the user.
