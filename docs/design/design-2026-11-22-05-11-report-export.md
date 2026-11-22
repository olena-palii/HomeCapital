# Design: Report export

Status: Approved (2026-11-22)

## Problem

Every report section has an export button: charts save a PNG, tables a CSV with the Total row ([user-interface.md 4.7](user-interface.md#47-report-page), [6.1](user-interface.md#61-reports-expenses)). A saved file must make sense on its own, away from the app, so a CSV names its currency in its headers, and a PNG its year and currency in its file name.

## Public interface

### `FileService.savePng` (`electron/services/files.ts`)

```ts
/** Where a file was saved, or that the user canceled (was `SaveCsvResult`). */
export type SaveFileResult = { saved: true; path: string } | { saved: false };

/**
 * Asks where to save, then writes the image.
 * @param defaultName - file name the dialog starts with, for example `expenses-pie-chart-2025-EUR.png`.
 * @param dataUrl - the image as `data:image/png;base64,...`.
 * @returns the path written, `{ saved: false }` when the user canceled, or an issue when `dataUrl` is not a PNG data
 *   URL or the write fails.
 */
async savePng(defaultName: string, dataUrl: string): Promise<Result<SaveFileResult>>;
```

- `saveCsv` keeps its behavior and returns `SaveFileResult`.
- `WriteText` becomes `WriteFile = (path: string, data: string | Uint8Array) => Promise<void>`.
- `chooseSavePath` in `main.ts` takes the dialog's file type from the extension of `defaultName`: `CSV` for `.csv`, `PNG` for `.png`.
- `files.savePng` joins `methods` in `ipc/contract.ts`; the call is logged like `saveCsv`.

### `ReportColumn` and `ReportTable` (`src/components/reports/ReportTable.tsx`)

```ts
export type ReportColumn<Row> = {
  key: string;
  /** In the table: "Mand. %". */
  header: string;
  /** In the file: "Mandatory %", "Mandatory (EUR)"; `header` when not set. */
  fileHeader?: string;
  /** How the value is shown: text as is, cut; amounts and percentages through the formatters, percentages muted. */
  kind: 'text' | 'amount' | 'percent';
  value: (row: Row) => string | number;
};
```

- `ReportTable` looks as before; it formats `amount` with `formatAmount`, `percent` with `formatPercent` in `text-muted` (`text` in the Total row). `muted` is gone.
- `reportCsv(columns, rows, total): string[][]` (same file): the header row of `fileHeader ?? header`, one row per row, the Total row; text as is, `amount` through `fileAmount`, `percent` through `filePercent`.

### File formats (`src/format/formatters.ts`)

```ts
/** An amount as files have it (user-interface.md 4.6): no thousands separators, a point, two decimals: `-1234.50`. */
export function fileAmount(value: number): string;
/** A percentage as files have it: one decimal, no sign: `66.7`. */
export function filePercent(value: number): string;
```

### `ReportSection` (`src/components/reports/ReportSection.tsx`)

New and changed props:

```ts
/** True while the export of this section runs: the export button is disabled. */
exporting?: boolean;
/** Called with the node to capture: the content of the section. */
onExport?: (node: HTMLElement) => void;
```

- The capture node wraps the content only: the image is the chart, without the title row.
- The export button stays enabled only in `ready`, not while `exporting`, and not while the content is faded under the spinner, which is also `inert`.

### `useReportExport` (`src/pages/reports/useReportExport.ts`)

```ts
export function useReportExport(): {
  /** Whether the export of the section with this key runs. */
  exporting: (key: string) => boolean;
  /** Draws the node with `toPng` (`pixelRatio: 2`, `surface` background) and saves it with `files.savePng`. */
  png: (key: string, node: HTMLElement, fileName: string) => void;
  /** Saves the rows with `files.saveCsv`. */
  csv: (key: string, fileName: string, rows: string[][]) => void;
  /** The "Could not export" alert while an export failed, else `null`. */
  alert: ReactNode;
};
```

- Each running export keeps its section's button disabled until its own save answers, whatever the answer; several can run at once.
- A save or a cancel shows nothing. A failed draw, an `{ ok: false }` answer, or a rejected call opens the "Could not export" alert of 4.6: Danger, `CircleAlert`, the error message, OK.

### `ExpensesReportPage`

| Section              | Export | File name                                       | Content                                             |
| -------------------- | ------ | ----------------------------------------------- | --------------------------------------------------- |
| Expenses by Category | PNG    | `expenses-pie-chart-{year}-{currency}.png`      | the donut and its legend                            |
| Expense Summary      | CSV    | `expense-summary-{year}.csv`                    | `reportCsv(expenseColumns(currency), rows, totals)` |
| Expense Monthly      | CSV    | `expense-monthly-{year}.csv`                    | the same, of the monthly summary                    |
| Expense History      | PNG    | `expense-history-{first}-{last}-{currency}.png` | the legend in its current state and the lines       |

`expenseColumns(currency)`: file headers in full, amounts with the currency: Category; Total (EUR), Total %; Mandatory (EUR), Mandatory %; Non-Mandatory (EUR), Non-Mandatory %; Regular (EUR), Regular %; Non-Regular (EUR), Non-Regular %. The History file name takes the first and last year of the `history` answer.

## Data model

No change.

## Module shape

- `electron/services/files.ts`: `savePng`, `SaveFileResult`, `WriteFile`; `electron/main.ts`: `chooseSavePath` filter by extension; `electron/ipc/contract.ts`: `files.savePng`.
- `src/format/formatters.ts`: `fileAmount`, `filePercent`.
- `src/components/reports/ReportTable.tsx`: `kind`, `fileHeader`, `reportCsv`; `ReportSection.tsx`: `exporting`, `onExport(node)`.
- `src/pages/reports/useReportExport.ts` (new), `src/pages/reports/expense-columns.ts`: `expenseColumns(currency)`.
- New dependency `html-to-image` `~1.11.13`, imported only in `pages/reports/useReportExport.ts`.
- Gallery: the table examples with `kind`.
- [user-interface.md](user-interface.md):
  - 4.7 **Report tables**: exported CSV files have the full column names, the currency in the amount headers, amounts and percentages as numbers (4.6), and the Total row.
  - 4.7 **Charts**: an exported PNG is the chart on `surface`; a save shows nothing; a failure opens "Could not export" as in 4.6.
  - 6.1: the PNG file names with the year and the currency: `expenses-pie-chart-{year}-{currency}.png`, `expense-history-{first}-{last}-{currency}.png`.
  - 8 Roadmap: Report export checked.

## Boundaries

- [electron/README.md](../../electron/README.md): `savePng` takes and returns plain data; the save dialog stays in `main.ts` and reaches the service as `chooseSavePath`; the user action is logged in `registerHandlers`.
- [src/README.md](../../src/README.md): `components/reports` knows nothing of the app: `ReportSection` hands over the node, and the drawing and saving happen in `pages/reports`. Values only through `format/formatters.ts`.
- Tests replace `toPng` with `vi.mock('html-to-image')`; the drawing itself is not tested.
