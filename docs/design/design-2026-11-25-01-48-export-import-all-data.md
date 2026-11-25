# Design: Export and Import All Data

Status: Approved (2026-11-25)

## Problem

Data can be exported and imported only one table at a time, so keeping a copy of everything, or bringing it back
into a new database, takes a file dialog per table. A set of data must be saved and loaded in one step.

## Public interface

`TransferService` (in `electron/services/transfer.ts`):

- `exportAll(): Promise<Result<ExportAllResult>>`: asks for a folder, then writes one CSV file per table into it. A
  file of the same name is overwritten; other files of the folder are left alone. An empty table gets a file with
  the header only.
- `importAll(): Promise<Result<ImportAllResult>>`: asks for a folder, then imports its files, in table order, through
  the `import` of the service of each table. Stored rows are kept; duplicates follow the rule of each table.
- `replaceAll(): Promise<Result<ImportAllResult>>`: asks for a folder, deletes the stored rows, then imports as
  `importAll` does.

```ts
type TransferTable =
  | 'rates'
  | 'categories'
  | 'incomeCategories'
  | 'institutions'
  | 'accounts'
  | 'expenses'
  | 'incomes'
  | 'dividends'
  | 'taxes'
  | 'commissions'
  | 'balances';

type ExportAllResult = { saved: false } | { saved: true; path: string; rows: Partial<Record<TransferTable, number>> };
type ImportAllResult =
  { opened: false } | { opened: true; path: string; tables: Partial<Record<TransferTable, ImportResult>> };
```

Tables and files, in the order they are imported (a table comes after the tables it points at):

| Table            | File                    |
| ---------------- | ----------------------- |
| rates            | `rates.csv`             |
| categories       | `categories.csv`        |
| incomeCategories | `income-categories.csv` |
| institutions     | `institutions.csv`      |
| accounts         | `accounts.csv`          |
| expenses         | `expenses.csv`          |
| incomes          | `incomes.csv`           |
| dividends        | `dividends.csv`         |
| taxes            | `taxes.csv`             |
| commissions      | `commissions.csv`       |
| balances         | `balances.csv`          |

Rules:

- Columns of a file: every export column of the table that its import reads, in the order of `describe()`. Converted
  amounts and their currency are left out: import computes them.
- Rows of a file are in the order they were added, so a file imported into an empty database and exported again is
  the same file.
- Files are written as `files.saveCsv` writes them: UTF-8 with a byte order mark, dates `YYYY-MM-DD`, numbers with
  `.` decimals. Import reads them in these formats, without guessing.
- A file missing from the folder is skipped and has no entry in the result. For `importAll`, a folder with none of
  the files is an issue: `No data files found in <folder>`. For `replaceAll`, such a folder only deletes: the
  result has no tables.
- A file that cannot be read or written is an issue that names the file; the tables before it stay as they are.
- Failed rows of a table do not stop the other tables; the result carries the `ImportResult` of every table.
- `replaceAll` deletes the rows of the ten tables after `rates`, in reverse order, through `batchDelete` of their
  services; rates are deleted only when the folder has `rates.csv`. Built-in rows (the Unknown categories) stay.
  The files are read first, and the delete and the import run in one transaction: a folder that cannot be read
  deletes nothing.
- Default currencies, the currency and country catalogs, and the source of a row (entered or imported) are not part
  of the files. Imported rows are marked as imported.

### App menu

A `File` menu with:

- `Export All Data...`
- `Import All Data...`
- `Import and Replace All Data...`: only in a development run (`app.isPackaged` is false). It first asks to confirm:
  `Replace all data? Every stored record is deleted before the import.`

Each item shows its result in a system message box: the folder, then one line per table (`expenses: 412 exported`;
`expenses: 412 imported, 3 duplicates, 0 failed`). After an import the app window loads again, so every page shows the imported
data. A canceled folder dialog shows nothing.

## Data model

No change.

## Module shape

```
electron/
  services/transfer.ts     # new: TransferService
  services/services.ts     # wiring; createServices takes chooseFolder
  ipc/contract.ts          # transfer has no methods for the renderer
  menu.ts                  # File menu, result message boxes
  main.ts                  # folder dialog, window reload after an import
```

`TransferService` takes the services of the tables, `chooseFolder: () => Promise<string | null>`, `transact`, and the
file reads and writes (Node `fs` by default). No new domain folder.

## Boundaries

- [electron/README.md](../../electron/README.md): services are wired only in `createServices`; a service that writes
  into another table calls the service of that table, never its repository, inside one transaction.
- Nothing is reachable from the renderer: the menu calls the service in the main process.
- Behavior rules go to [data-storage.md](../data-storage.md), as a new capability "Export and import all data".
- A new table with import and export is added to the table list of `TransferService`; the round trip test covers
  every table of the list.
