# Design: Transaction Links

Status: Approved (2026-12-07)

## Problem

Transactions are stored and browsed, but nothing is made of them: an expense, an income, a tax, a commission, a
dividend, and a side of a transfer are still typed apart from the statement. The user needs to make these records
out of a transaction by hand, see which transactions still wait, and have a record know the transaction it came
from.

## Stages

1. **Prototype in the gallery**, built on the branch `prototype_transaction_links`: the Linked Records section, the
   Transaction section of a record, the status badge, the notice of locked fields, the toast, the tabs of
   Reconciliation, and the page put together from invented data. No table, no service.
2. **Storage and services.** The link, the status, the rules of a linked record, the pages.

## Examples

| Transaction                  | Records made of it                                             | Adds up   |
| ---------------------------- | -------------------------------------------------------------- | --------- |
| `-45.00 EUR` card payment    | expense `45.00`                                                | `-45.00`  |
| `-105.00 EUR` purchase       | expense `100.00`, commission `5.00`                            | `-105.00` |
| `+800.00 EUR` salary         | income `1000.00`, withheld tax `200.00`                        | `+800.00` |
| `+980.00 EUR` wire           | income `980.00`; the External commission `20.00` is not linked | `+980.00` |
| `+12.00 EUR` money back      | expense `-12.00`, a refund linked to its original              | `+12.00`  |
| `-300.00 EUR` to own account | transfer with the outgoing side `300.00`                       | `-300.00` |
| `0.00 EUR` card check        | none; ignored                                                  | Ignored   |

## Public interface

### Status of a transaction

Worked out on every read, never stored, apart from Ignored:

| Status     | When                                                                    |
| ---------- | ----------------------------------------------------------------------- |
| `ignored`  | the user ignored the transaction                                        |
| `approved` | it has records, and they add up to its amount, compared at two decimals |
| `pending`  | every other transaction                                                 |

What a record adds: an expense, a tax, and a commission add minus their amount; an income and a dividend add their
amount; an outgoing side adds minus its amount, an incoming side its amount. The amount of a refund is below zero,
so it adds the other way with no rule of its own.

### `TransactionService` (in `electron/services/transactions.ts`)

- `list` rows gain `status`, `records` (how many records the transaction has), `linked_amount` (what they add up
  to), and `status_at`: when the transaction was ignored, or when the newest of its records was made; none for a
  transaction that has no record and is not ignored. The filter gains
  `status: ('pending' | 'approved' | 'ignored')[]`, and the sort takes `status_at`. The filter of the bank status
  keeps its key and is named Bank Status on the pages.
- `statusCounts(filter): { pending: number; approved: number; ignored: number }`: how many transactions of the
  filter have each status, for the tabs of Reconciliation.
- `ignore(selection): Result<{ ignored: number; skipped: number }>`: marks the selected transactions ignored. A
  transaction with records is skipped.
- `restore(selection): { restored: number }`: ends it.
- `relations(selection)` also counts, per table, the records the selected transactions have, for the warning of a
  delete.
- `batchDelete` deletes the linked records of the selected transactions with them; see below.
- The export of the page and `transactions.csv` of Export All gain the column `ignored`, `Yes` or `No`; Import All
  reads it.

### `TransactionLinkService` (new, in `electron/services/transaction-links.ts`)

The one place that works across the tables of records, as `RefundService` does for refunds.

```ts
type LinkTable = 'expenses' | 'incomes' | 'taxes' | 'commissions' | 'dividends' | 'transfers';

type LinkedRecord = {
  table: LinkTable;
  id: number; // the id of the transfer for a side
  direction?: 'outgoing' | 'incoming';
  original_amount: number; // as its table stores it
  adds: number; // what it adds to the transaction, signed
  description: string | null;
  label: string; // the category, the type, the stock, or the other account of a transfer
};

type TransactionRecords = {
  status: 'pending' | 'approved' | 'ignored';
  amount: number;
  currency: string;
  linked: number;
  remainder: number; // amount - linked
  records: LinkedRecord[];
};

type RecordTransaction = {
  id: number;
  status: 'pending' | 'approved' | 'ignored';
  bank_description: string | null;
  bank_counterparty: string | null;
  bank_original_amount: number | null;
  bank_original_currency: string | null;
};
```

- `records(transactionId): Result<TransactionRecords>`.
- `defaults(transactionId, table): Result<Record<string, unknown>>`: what the dialog of a new record starts with:
  the date, the currency, and the account of the transaction, and the amount that is left, in the sign of the
  table. On a transaction of `+800.00` with an income of `1000.00` the tax starts at `200.00`; on `+12.00` with no
  records an expense starts at `-12.00`. For `transfers` the side is outgoing when the remainder is below zero and
  incoming otherwise, with the amount without its sign.
- `create(transactionId, table, input): Result<{ id: number }>`: stores the record through the service of its
  table with `transaction_id` set. The date, the currency, and the account of `input` are replaced by those of the
  transaction; the amount is the one of `input`. Fails with `Transaction is ignored` on an ignored transaction,
  with `Transaction is approved` on an approved one, and with the issues of the table otherwise.
- `of(table, recordId): RecordTransaction | null`, with `direction` for a transfer: the transaction of a record,
  for its details and for opening it on Reconciliation.

A record never loses its transaction while both exist: there is no unlink. Linking a record that exists to a
transaction is not offered: records come from transactions.

### Services of the records

Expenses, incomes, taxes, commissions, dividends, and the sides of a transfer get the field `transaction_id`
(`isImported = false`, set by `TransactionLinkService.create` only and never changed).

- **Locked:** an update that changes the date, the currency, or the account of a linked record fails on that
  field with `Follows the linked transaction`. For a transfer the lock is per side. The amount of a linked record
  (of a side, its own amount) is changed by an update as any other value; the status follows from the records.
- **Batch update:** skips the locked fields and the amount of linked records and answers `locked`, the number of
  such records, next to `updated`, so a change of many amounts takes no transaction off Approved unnoticed.
- **Delete** of a linked record, on its own page or from Reconciliation, is the delete of today; its transaction
  is `pending` again when what is left no longer adds up.
- **External:** an External tax or commission takes no transaction: `External record has no transaction`.
- **Filter** `transaction: boolean` (Linked to a transaction): the records with a transaction, or without one. On
  Transfers a transfer with a linked side is linked.
- A refund linked to its original keeps both links: the mirrored values come from the original, the locked ones
  from the transaction.
- Merge of two transfers with one side keeps the transaction of each side; split gives them back.
- The export of a table may include the column `bank_description`, read from the transaction; an import ignores
  it. Export All does not write it, and Import All links nothing, as with fees and refunds.

### A transaction changes or goes away

- **Changed by a later import** (the changed-operation rule of the import): its records take the new date,
  currency, and account. A record that is the only one of its transaction and added up to it takes the new
  amount. Other records keep their amounts, and the transaction is `pending` when they no longer add up.
- **Deleted**, alone, in a batch, or by the undo of a statement import: its linked records are deleted with it,
  each as its own table deletes a record, in the same database transaction.
  - A linked side of a transfer with two sides: only that side is removed, and the transfer stays with its other
    side. A transfer with that side alone is deleted.
  - The warning before the delete names the counts per table: `Also deletes 12 expenses, 2 commissions, and 1
side of a transfer`. `undoCounts` of `StatementImportService` gains the same counts.
  - A fee or a refund that pointed at a deleted record stays, linked to nothing, as after any delete of its
    record.

### Pages

**Transactions** stays the ledger of the statements and the audit of the imports: Import, Export, Delete, the
totals of money in and money out, newest first, every status.

- The column Status with its badge, and the filter Status.
- The details: the bank fields, Related Records (the statements), History, and Linked Records, read only: each
  record opens on its own page. No New record, Ignore, Restore, Edit, or Delete of a record here.

**Reconciliation** (new, the section Statements, after Transactions) is where transactions are reviewed and
records are made.

- **Tabs** at the left, each with its count: Pending (warning), Approved (success), Ignored (neutral). Pending is
  sorted oldest first; Approved and Ignored by `status_at`, the one changed last first.
- **Table:** the columns of Transactions with Columns with data and Default columns, its search, and its filters
  without Status. No actions on a row.
- **Selection bar:** Ignore on Pending, Restore on Ignored.
- **Details:** every bank field that has a value; New record (Expense, Income, Tax, Commission, Dividend,
  Transfer), Ignore, or Restore; Linked Records, each record opening on its own page, with Edit and Delete on the
  record. No Related Records and no History.
- **New record:** the Add dialog of the table, opened with `defaults`. Account, date, and currency are disabled
  under one notice of locked fields at the top of the dialog; the amount is filled and may be changed before
  saving.
- **Edit of a linked record**, here and on its own page: account, date, and currency are disabled under the same
  notice; the amount may be changed.
- **After an action:**
  - a transaction that stays on its tab keeps its details open, with what is left of its amount;
  - a transaction that leaves its tab (Pending to Approved, Pending to Ignored, Ignored to Pending, Approved to
    Pending after a record is changed or deleted): the table loads again, the first row of the tab opens in the details, or
    the details close when the tab is empty, and a toast at the top right says what happened, with Open: it shows
    the tab the transaction went to, with its details open.

| Change                                | Toast                                          |
| ------------------------------------- | ---------------------------------------------- |
| Pending to Approved                   | `Transaction approved`                         |
| Pending to Ignored                    | `Transaction ignored`                          |
| Ignored to Pending                    | `Transaction restored`                         |
| Approved to Pending, a record changed | `Record changed: transaction moved to Pending` |
| Approved to Pending, a record deleted | `Record deleted: transaction moved to Pending` |

**Records** (Expenses, Incomes, Taxes, Commissions, Dividends, Transfers):

- the details get the section Transaction: Bank Description, Counterparty, and Operation Amount when the
  transaction has one (`45.00 EUR` on a record of `1 152.30 CZK`), with Open transaction: it shows Reconciliation
  on the tab of the status of the transaction, with its details open;
- the filter Linked to a transaction: Yes, No;
- Bulk Update reports `Skipped the locked fields of 3 linked records`.

## Data model

Changed tables `expenses`, `incomes`, `taxes`, `commissions`, `dividends`, `transfer_sides`:

| column         | type    | notes                                                                |
| -------------- | ------- | -------------------------------------------------------------------- |
| transaction_id | INTEGER | null; references `transactions.id` with no action on delete; indexed |

The reference has no action on delete on purpose: a transaction is never deleted under its records, the service
deletes them first.

Changed table `transactions`:

| column     | type    | notes                                                   |
| ---------- | ------- | ------------------------------------------------------- |
| ignored_at | INTEGER | null; the time the transaction was ignored, while it is |

New view `transaction_records`: one row per linked record of the six tables: `transaction_id`, `table`,
`record_id`, `direction`, `original_amount`, `adds`, `description`, `created_at`.

Changed view `transactions_list`: gains `ignored_at`, `records`, `linked_amount`, `status`, and `status_at`, from
`transaction_records`. The list views of the six tables gain `transaction_id`.

One migration for the release: the columns, the indexes, and the views.

## Module shape

- `electron/services/transaction-links.ts`: `TransactionLinkService`, new. No new domain: it links the existing
  ones.
- `electron/services/transactions.ts`: status, `statusCounts`, `ignore`, `restore`, the counts of `relations`.
- `electron/services/core/converted.ts`: the lock of a linked record and the batch update that skips it, next to
  the rules of refunds; `electron/services/transfer-sides.ts` for the sides.
- `electron/ipc/contract.ts`: `transactionLinks: ['records', 'defaults', 'create', 'of']`; `transactions` gains
  `statusCounts`, `ignore`, and `restore`.
- `src/components/base/`: `Toast`, `ActionMenu`, and `Tabs` with `align`, from the prototype.
- `src/components/data/`: `TransactionRecordsSection`, `RecordTransactionSection`, `TransactionStatusBadge`,
  `LockedFieldsNotice`, from the prototype.
- `src/pages/transactions/` (new folder of `pages/`): what Transactions, Reconciliation, and the pages of records
  share about links: loading the records of a transaction, the dialogs of a new and of an edited record of every
  table, the section of a record.
- `src/pages/ReconciliationPage.tsx`, new; `src/layout/menu.ts` gets its item; `App` opens a page on a given
  transaction, for Open and Open transaction.

## Architecture map

`TransactionLinkService` is added to `docs/architecture/grand-capital.c4`, depending on the services of the six
tables and on `TransactionService`.

## Boundaries

- `transaction_id` of a record is written only through `TransactionLinkService`, which calls the service of the
  table; it never writes a row itself (the rule of `RefundService`).
- A transaction is still written only by `TransactionService`: `ignored_at` by `ignore` and `restore`, everything
  else by the imports and the undo. `TransactionService` does not know the tables of records: before it deletes
  transactions, and after a changed operation and after `revert`, it tells its listeners which transactions, and
  `TransactionLinkService` subscribes in its constructor: it deletes the records, or makes them follow.
- The status is read from the view; no service adds up records in code, and nothing stores `approved` or
  `pending`.
- Joins live in the views: `transaction_records` is the only place that knows what each table adds.
- Investments and Crypto Investments take no transaction in this release.
- `src/pages/transactions/` imports `shared/`, `accounts/`, and `data/`. Added to the import rules of
  `src/README.md` and to `eslint.config.js`.
