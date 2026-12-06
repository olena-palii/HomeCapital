# Statement Imports

Status: Approved (2026-12-06)

## Problem

An import of a statement leaves no record of what it did: which transactions the file created, filled, or
changed, and what they held before. So a bad file cannot be undone, a change by the bank is seen only in the
result of the wizard, and a transaction has no history. This release records every import, shows the imports on
a page Statements, and undoes an import by deleting it.

Built after Backup: it relies on Export All without links and on the rule that a merged migration is never
changed.

## Terms

- **Statement import**: one file imported into Transactions. The page and the interface call it a statement;
  the code calls it `StatementImport`, because `ImportService` is the base class of every service that imports.
- **Statement**: the period of one account inside a statement import.
- **Operation**: what an import did to a transaction: `created`, `updated` (filled values or a new status), or
  `changed` (another value than the stored one).

## Public interface

### `StatementImportService` (new, `window.api.statementImports`)

```ts
type StatementOperation = 'created' | 'updated' | 'changed';

type StatementImportRow = {
  id: number;
  imported_at: number;
  file_name: string;
  institution_id: number;
  institution_name: string;
  /** How many accounts the file has rows of. */
  accounts: number;
  /** The label of the account of a file with one account; null with several. */
  account: string | null;
  /** From the earliest start to the latest end of its statements. */
  period_from: string;
  period_to: string;
  created: number;
  updated: number;
  changed: number;
};

type StatementImportFilters = {
  institution_id?: number[];
  /** Imports whose period has a day in the range: the year of the header. */
  period?: { from: string; to: string };
  /** Set only by a link of Related Records. */
  account_id?: number[];
  transaction_id?: number[];
};

type StatementImportDetails = StatementImportRow & {
  statements: {
    id: number;
    account_id: number;
    account: string;
    period_from: string;
    period_to: string;
    created: number;
    updated: number;
    changed: number;
  }[];
};

/** What deleting imports does, for the confirmation. */
type UndoCounts = { created: number; undone: number; kept: number };

class StatementImportService {
  /** Newest first by default; search by file name; sort by any column of the row. */
  list(options): { items: StatementImportRow[]; total: number };
  get(id: number): StatementImportDetails | undefined;
  /** The imports for the filter of Transactions, newest first. */
  choices(): { id: number; file_name: string; imported_at: number }[];
  /** `transactions` once per operation that has rows, each with its count and operation. */
  relations(id: number): Relation[];
  export(selection, columns): Result<string[][]>;
  /** Changes the period of one statement. */
  updatePeriod(statementId: number, period: { from: string; to: string }): Result<StatementImportDetails>;
  undoCounts(selection): UndoCounts;
  /** Undoes the selected imports, newest first, and deletes them with their statements; one transaction. */
  batchDelete(selection): Result<UndoCounts>;
}
```

- No `create`, `update`, or `import`: an import comes only from `TransactionService.importStatement`.
- `export` columns: `imported_at`, `file_name`, `institution`, `accounts`, `period_from`, `period_to`,
  `created`, `updated`, `changed`. `accounts` is the label of the one account, or the count.
- `updatePeriod` issues: `Statement To must not be before Statement From` (as today), and
  `Period must include every transaction the statement created`.

**Undo of an import**, per transaction it wrote:

- one it created is deleted, also when a later import filled or changed it;
- each field it wrote goes back to the value before when the field still holds the value the import wrote;
- a field that holds another value stays and is counted in `kept`.

`created` counts deleted transactions, `undone` and `kept` count fields. A value that goes back is written as a
change by an import is, so converted amounts are worked out again. Several imports are undone from the newest
to the oldest, so a field two of them wrote goes back through both.

### `TransactionService`

```ts
type TransactionFilters = {
  // as today, and:
  statement_import_id?: number[];
  /** Read only with `statement_import_id`. */
  operation?: StatementOperation[];
};

type TransactionHistoryEntry = {
  statement_import_id: number;
  file_name: string;
  imported_at: number;
  operation: StatementOperation;
  /** Empty for `created`. */
  changes: { field: TransactionField; before: unknown; after: unknown }[];
};

class TransactionService {
  /** Newest first. */
  history(id: number): TransactionHistoryEntry[];
  /** `statement_imports` with the number of imports that wrote the transaction. */
  relations(id: number): Relation[];
}
```

- `importStatement` stores a statement import for a file with at least one read row, a statement for each
  account it read a row of, also when a stored statement covers the period, and one row per transaction it
  created, updated, or changed. A duplicate gets no row. `StatementImportResult` gets
  `statement_import_id: number | null`.
- `list` with `statement_import_id` answers the transactions those imports wrote; with `operation` only those
  written that way.
- `TransactionSummary` loses `net`.

### Other services

- `AccountService.relations` adds `statement_imports`: the imports that have a statement of the account.
- `StatementService` keeps `record`, which now takes the import and always stores a statement. It loses
  `import`, `export`, and its file columns.
- `DataTransferService`: `statements.csv` is written from `StatementImportService.export` with every column,
  and Import All does not read it. Transactions that Import All stores have no statement import and no history.
  Remove All Data deletes the statement imports with their statements and rows as plain rows, with no undo.

## Data model

One migration, `0031_statement_imports`. It deletes the stored statements: they have no import.

**`statement_imports`** (new)

| Column           | Type    | Notes                                      |
| ---------------- | ------- | ------------------------------------------ |
| `id`             | integer | primary key                                |
| `created_at`     | integer | the time of the import                     |
| `file_name`      | text    | not null                                   |
| `institution_id` | integer | not null, references institutions, cascade |

**`statements`** (changed): `import_id` integer, not null, references `statement_imports`, cascade.
`file_name` is dropped.

**`statement_transactions`** (new)

| Column           | Type    | Notes                                                         |
| ---------------- | ------- | ------------------------------------------------------------- |
| `id`             | integer | primary key                                                   |
| `statement_id`   | integer | not null, references statements, cascade                      |
| `transaction_id` | integer | not null, references transactions, cascade                    |
| `operation`      | text    | `created`, `updated`, `changed`                               |
| `changes`        | text    | JSON, null for `created`: `{"bank_category": [null, "5411"]}` |

Unique on (`statement_id`, `transaction_id`); index on `transaction_id`.

An import left without statements is deleted: `StatementImportService` registers with `AccountService`, as
transfers do, and removes such imports when accounts are deleted.

## Module shape

Main process:

- `electron/db/schema/statementImports.ts` (new), `statements.ts`, `enums.ts` (`statementOperations`).
- `electron/services/statement-imports.ts` (new): the service above.
- `electron/services/transactions.ts`: records what `write` did, the two filters, `history`, `relations`.
- `electron/services/statements.ts`, `accounts.ts`, `data-transfer.ts`, `electron/ipc/contract.ts`.

Renderer:

- `src/pages/StatementsPage.tsx` (new): one row per import, the filters year and institution, search, details
  with the accounts and Edit period, Related Records, Delete with the three counts. No Add and no Import.
- `src/layout/menu.ts`: Statements after Transactions in the section Statements.
- `src/pages/TransactionsPage.tsx`: the filters Statement and Operation, History in the details, Related
  Records.
- `src/pages/data/relations.ts`: the targets `statement_imports` and `transactions` by operation.
- `src/components/data`: a History section of the details panel (`Amount: 10.00 => 11.00`), added to the
  gallery; the wizard demo of the gallery labels its fields `Statement From` and `Statement To`.

No new domain.

## Boundaries

- Services never import `electron`; the page reaches `StatementImportService` only through `window.api`.
- `components/data` knows nothing about the app: the History section gets its lines as props.
- A filter of Statements set by a link (`account_id`, `transaction_id`) has no control in the filter panel; the
  page shows it as the filters of a link are shown and clears it with Clear filters.
- Transactions stay evidence: only an import and the undo of an import write them.
- The migration of Transactions is not changed; this release adds its own.
