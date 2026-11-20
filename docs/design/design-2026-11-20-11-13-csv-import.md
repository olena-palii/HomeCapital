# Design: CSV import wizard

Status: Approved (2026-11-20)

## Problem

Every data page imports records from a CSV file through a four-step wizard ([user-interface.md 4.5](user-interface.md#45-csv-import-wizard)). The backend already imports a parsed table with a column mapping and returns counts and the duplicate and error tables (`import`); the app cannot yet read a file, detect its separator and encoding, map its columns, or show the result. This item adds the wizard, the Import CSV button on the data page, and the Categories import fields.

## Public interface

### Reading CSV (`src/csv/`)

Pure functions; no React, no `window.api`.

```ts
export type Separator = ',' | ';' | '\t' | '|';
export type Encoding = 'utf-8' | 'windows-1251' | 'windows-1250' | 'windows-1252';
export type CsvSettings = { separator: Separator; encoding: Encoding };

/**
 * Decodes and parses the file's bytes. Settings left out are detected.
 * @returns the rows, header first, with unique headers, and the settings used.
 */
export function readCsv(
  bytes: Uint8Array,
  settings?: Partial<CsvSettings>,
): { rows: string[][]; settings: CsvSettings };

export type ImportField = { key: string; label: string; required: boolean };
/** Column index -> field key; a column left out is not imported. */
export type Mapping = Record<number, string>;

/** Maps each column whose header equals a field's key or label, ignoring case; each field to the first such column. */
export function autoMap(header: string[], fields: ImportField[]): Mapping;
/** Required fields no column is mapped to, in field order. */
export function missingRequired(mapping: Mapping, fields: ImportField[]): ImportField[];
```

- **Encoding.** UTF-8 when the bytes start with a UTF-8 byte order mark or decode with `new TextDecoder('utf-8', { fatal: true })`; the whole file is checked. Otherwise the first 64 KB are decoded with each Windows encoding, and the one with the most plausible words wins; ties go to 1251, then 1252, then 1250. A word (`\p{L}+`) with letters outside ASCII is plausible when its letters are of one script (Latin or Cyrillic) and it is Cyrillic or at most half of its letters are outside ASCII. The byte order mark is not part of the text.
- **Separator.** The header and the first 10 rows are parsed with each separator. The score is the number of those rows with as many cells as the header; a separator that gives a header of one cell has no score. The highest score wins; ties go in the order `,` `;` Tab `|`; with no score at all, `,`.
- **Rows.** papaparse with the separator, empty lines skipped. Headers are trimmed; an empty one becomes `Column {N}` (1-based), and a repeat, ignoring case, gets ` (2)`, ` (3)`, and so on, so the backend maps every column by its own header. These headers are shown on Map and are the header of the duplicates and errors files.

### Wizard (`src/components/data/import/`)

```tsx
export type ImportWizardProps = {
  /** "category": the mapping list title "Map CSV columns to category fields". */
  recordName: string;
  /** Importable fields in the standard order: the order of the mapping dropdown and the preview. */
  fields: ImportField[];
  /** Imports the rows with the backend mapping header -> field key. */
  onImport: (rows: string[][], columns: Record<string, string>) => Promise<ImportResult>;
  /** Saves the duplicates or errors table; the page picks the file name. */
  onDownload: (kind: 'duplicates' | 'errors', rows: string[][]) => Promise<Result<SaveCsvResult>>;
  onClose: () => void;
};
```

The page mounts it only while open, so closing it in any way resets it to Upload. The page wraps `onImport` so the table reloads when the call settles, also after the wizard was closed.

- **Frame.** `Dialog` titled "Import from CSV", as wide as the other dialogs. A step indicator **1 Upload → 2 Map → 3 Confirm → 4 Result** as in 4.5.
- **Upload.** Drop area and **Browse Files** (`<input type="file" accept=".csv">`, the system file dialog). A file counts as CSV by its `.csv` extension, ignoring case. Under the area, in `danger-light`: "Only CSV files can be imported." for another file type, "The file is empty." when there are no rows, "The file has no rows to import." when there is only a header. A text disappears when another file is picked. Of several dropped files, the first `.csv` one is used. Button: Cancel.
- **Map.** File card (`FileText`, name, "{N} columns detected"), Separator and Encoding (`Select`, detected values selected; a change reads the file again and maps from scratch), "Only one column was found. Check the separator." warning with one column, the mapping message box, and the list "Map CSV columns to {record} fields": per column its header and a `Select` of "Do not import" and the fields, required ones as `Name *`; a field used by another column is disabled with the hint "Mapped to {column}". Message: success "All required fields are mapped", warning "Please map all required fields: Name" (fields in field order, comma-separated). Back, Next; Next with a missing required field stays and turns the message into an error.
- **Confirm.** "Data Preview (first 5 rows)": a plain table of the mapped columns in field order, headed by the field labels, cells as in the file, long values cut with a tooltip, horizontal scroll when wide. Back, Import.
- **Result.** While running: `Spinner`, "Importing data...", "This may take a few moments", no buttons. Then:
  - `failed === 0`: success box "Import Successful!", "Successfully imported N record(s)", and "N duplicate(s) skipped" when there were some; every step `success`.
  - `failed > 0`: error box "Import Completed with Errors!" with imported, duplicates skipped, and "N error(s) occurred"; the Result circle `danger` with `CircleAlert`.
  - a rejected call: error box "Import Failed" with its message; the Result circle `danger`.
  - **Download Duplicates** when duplicates were skipped, **Download Errors** when rows failed (`Download` icon); a failed save shows the error box "Could not save the skipped duplicates" or "Could not save the rows with errors" with the system's reason and "Choose another folder and try again." under the result; a canceled one nothing. **Close**.
- Counts and plurals through `format/formatters.ts`.

### Data page (`src/pages/data/`, changed)

```ts
export type DataPageConfig<...> = {
  // ...as before
  import: {
    /** Field keys in the standard order; labels come from `fields`. */
    required: (keyof TValues & string)[];
    optional: (keyof TValues & string)[];
    run: (rows: string[][], columns: Record<string, string>) => Promise<ImportResult>;
  };
};
```

- **Import CSV** (secondary, `Upload`) between Add and Export CSV, always enabled; opens the wizard.
- `onDownload` saves through `window.api.files.saveCsv('{fileName}-{kind}-{today}.csv', rows)`, for example `categories-errors-2026-11-20.csv`: UTF-8 with a byte order mark and commas, whatever the imported file used.
- When an import call settles, whatever its result, the table goes to page 1, the selection is cleared, and the records reload.

### Categories (`src/pages/CategoriesPage.tsx`, changed)

```ts
import: {
  required: ['name'],
  optional: ['color', 'type', 'mandatory', 'regular'],
  run: (rows, columns) => window.api.categories.import(rows, { columns }),
},
```

An exported Categories file (`Color,Name,Mandatory,Regular,Type`) maps itself.

### `user-interface.md` (changed)

- 4.5: the extension check, the empty-file texts, unique headers, the encoding and separator rules as above, the failed import box, the download file names and format, the save error box, the reload when the call settles.
- Roadmap: the CSV import wizard item is checked. The year list refresh after an import stays with Release 4.

## Data model

None.

## Module shape

- `src/csv/` (new folder): `read.ts` (`readCsv`, unique headers), `encoding.ts`, `separator.ts`, `mapping.ts` (`autoMap`, `missingRequired`), `index.ts`.
- `src/components/data/import/` (new folder): `ImportWizard.tsx`, `StepIndicator.tsx`, `UploadStep.tsx`, `MapStep.tsx`, `ConfirmStep.tsx`, `ResultStep.tsx`, `PreviewTable.tsx`; exported from `components/data`.
- `src/pages/data/DataPage.tsx`: the button, the wizard, the reload; `useDataPage.ts`: `DataPageConfig.import`.
- `src/pages/CategoriesPage.tsx`: the import fields and call.
- `src/gallery/`: the wizard at every step and the step indicator in every state.
- No main process change: `categories.import` and `files.saveCsv` are already in the IPC contract.

## Boundaries

- [src/README.md](../../src/README.md): `components/data/import` takes everything through props (no `window.api`), is built from `components/base`, and is in the gallery; only types are imported from `@services` (`ImportResult`, `SaveCsvResult`, `Result`). Values shown through `format/formatters.ts`.
- New rule for `src/README.md`: `src/csv/` holds pure CSV functions (decoding, separator and encoding detection, mapping) used by `components/data/import`; it knows no React and no app. Tests in `tests/unit/renderer/`.
- Validation stays on the backend: the wizard checks only that required fields are mapped; values are sent as they are in the file.
