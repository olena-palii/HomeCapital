# Design: CSV export

Status: Approved (2026-11-20)

## Problem

Every data page exports the records it shows to a CSV file ([user-interface.md 4.6](user-interface.md#46-csv-export)): every matching record in the current sort, the shown columns, one file name pattern per page. The backend already turns a selection and columns into rows (`export`); the app cannot yet write a file. This item adds saving a CSV file through the system save dialog, the Export CSV button on the data page, and the Categories file name.

## Public interface

### `FileService` (`electron/services/files.ts`)

```ts
/** Asks where to save a file; `null` when the user cancels. Main passes the system save dialog; tests pass a fake. */
export type ChooseSavePath = (defaultName: string) => Promise<string | null>;

export type SaveCsvResult = { saved: true; path: string } | { saved: false };

export class FileService {
  constructor(chooseSavePath: ChooseSavePath, write?: (path: string, text: string) => Promise<void>);

  /**
   * Asks where to save, then writes the rows as CSV: UTF-8 with a byte order mark, comma-separated, quoted where needed.
   * @param defaultName - file name the dialog starts with, for example `categories-2026-11-20.csv`.
   * @param rows - header row first.
   * @returns the path written, `{ saved: false }` when the user canceled, or the write error as an issue.
   */
  saveCsv(defaultName: string, rows: string[][]): Promise<Result<SaveCsvResult>>;
}
```

- The text is `'﻿' + Papa.unparse(rows)`; `write` defaults to `fs.promises.writeFile(path, text, 'utf8')`.
- A failed write returns `{ ok: false, issues: [{ message }] }` with the system's message, so the renderer shows it; the IPC handler logs it like any failed call.
- `createServices(db, client, now, chooseSavePath)` builds it; `chooseSavePath` defaults to one that always cancels, so tests and seeds need nothing. `main.ts` passes `dialog.showSaveDialog` on the app window with a CSV filter.
- `ipc/contract.ts`: `files: ['saveCsv']`. The call log shows the file name and the row count, never the cells.

### Data page (`src/pages/data/`, changed)

```ts
export type DataPageConfig<...> = {
  // ...as before
  /** First part of the export file name: `categories` gives `categories-2026-11-20.csv`. */
  fileName: string;
  export: (selection: TableSelection<TFilter, TRow>, columns: string[]) => Promise<Result<string[][]>>;
};
```

- **Export CSV** (secondary, `Download`) on the right of the title row, after Add. Disabled while there are no matching records or every column is hidden.
- A click asks `export` for every matching record: the current filters, search, and sort, with no `excludeIds`; the selection is ignored. The columns are the shown ones, in table order.
- The header row of the file is the headers of those columns as the table shows them (`Color,Name,...`), in place of the field names the backend writes, so the import maps them by name. The values are the backend's (`Yes` / `No`, the type as stored).
- Then `window.api.files.saveCsv('{fileName}-{today}.csv', rows)`, with today's local date as `YYYY-MM-DD`. A save shows nothing; a cancel does nothing.
- A failed export or save opens **Could not export**: an `AlertDialog`, Danger, with a `CircleAlert` icon, the message, and OK (also X and Esc). A rejected call shows its error message.

### Categories (`src/pages/CategoriesPage.tsx`, changed)

- `fileName: 'categories'`, `export: (selection, columns) => window.api.categories.export(selection, columns)`.
- The Type column shows the type as stored (`expenses`, `taxes`, `commissions`), as a badge; the Type filter and the Type field of the dialogs keep Expenses, Taxes, Commissions.

### `user-interface.md` (changed)

- 4.6: Export CSV opens the system save dialog with the file name filled in; the file is UTF-8 with a byte order mark, comma-separated; the header row is the column headers; the button is disabled with no rows or no shown columns; a failure opens Could not export. The year-dependent file names stay for Release 4.
- 5.2: Type column values `expenses`, `taxes`, or `commissions`.
- Roadmap: the CSV export item is checked.

## Data model

None.

## Module shape

- `electron/services/files.ts`: `FileService`, exported from the services barrel; built in `createServices`.
- `electron/ipc/contract.ts`: `files: ['saveCsv']`; `electron/ipc/handlers.ts`: short log of `saveCsv` arguments.
- `electron/main.ts`: the save dialog.
- `src/pages/data/DataPage.tsx`, `useDataPage.ts`: the button, the export request, the error dialog.
- `src/pages/CategoriesPage.tsx`: file name, export call, Type column.

No new folder.

## Boundaries

- [electron/README.md](../../electron/README.md): `FileService` does not import `electron`; the dialog reaches it as an injected function, like `RatesClient`, so it runs in plain Node tests. Services are built only in `createServices`. Listed IPC methods take and return plain data. User actions are logged once in `registerHandlers`.
- [src/README.md](../../src/README.md): the page reaches the main process only through `window.api`; the error dialog is built from `components/base`.
