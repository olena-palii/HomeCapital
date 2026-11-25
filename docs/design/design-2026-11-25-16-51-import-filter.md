# Design: Import Filter

Status: Approved (2026-11-25)

## Problem

A bank or broker statement mixes what belongs to different tables: money spent with a minus and money received with a
plus, dividends next to taxes, own transfers next to commissions. Import takes the whole file and fails on a negative
amount, so the file has to be edited by hand first. The import wizard must let the user say which rows of the file to
import, and read an amount written with a minus. Many statements also start with summary rows (the owner, the
period, the balance) above the table, so the wizard must know which row is the header of the table.

## Public interface

Everything happens in the renderer: the backend gets only the rows that pass, with the sign of the amount already
handled. No service, IPC, or import format changes.

### `src/csv/filter.ts` (pure functions)

```ts
/** What the import does with the sign of the amount column. */
type AmountSign = 'as-is' | 'absolute' | 'negative' | 'positive' | 'non-negative' | 'non-positive';

/** A filter on one column of the file. */
type ColumnFilter =
  | { column: number; condition: 'one-of' | 'not-one-of'; values: string[] }
  | { column: number; condition: 'contains' | 'not-contains'; text: string };

/** The rows to import and how many of the file they are. */
type Filtered = { rows: string[][]; kept: number; total: number };

/** The most values a column may have to be filtered by a choice of them. */
const VALUE_CHOICE_LIMIT = 50;

/** The distinct values of a column, trimmed, in file order; null when there are more than the limit. */
function distinctValues(rows: string[][], column: number): string[] | null;

/** The rows that pass, header first, with the sign of the amount handled. */
function filterRows(
  rows: string[][],
  options: { amountColumn?: number; sign: AmountSign; filters: ColumnFilter[] },
): Filtered;
```

Rules of `filterRows`:

- A row is imported when it passes the amount rule and every filter. There is no "or" between filters.
- Amount rule, by `sign`:

  | `sign`         | Rows that pass | Sign of the amount  |
  | -------------- | -------------- | ------------------- |
  | `as-is`        | all            | kept as in the file |
  | `absolute`     | all            | minus removed       |
  | `negative`     | less than 0    | minus removed       |
  | `positive`     | greater than 0 | kept                |
  | `non-negative` | 0 and greater  | kept                |
  | `non-positive` | 0 and less     | minus removed       |

- An amount is negative when its cell starts with `-` or `−` (U+2212), spaces aside; it is zero when the cell has no
  digit from 1 to 9; otherwise it is positive. The number itself is not read here, so the number format of the file
  does not matter.
- A cell with no digit at all (blank, text) passes the amount rule whatever the `sign`, so the import reports it as
  it does today.
- Without `amountColumn` the amount rule is not applied.
- `one-of` passes a row whose cell, trimmed, is one of `values`; `not-one-of` passes the others. A blank cell is the
  value `''`.
- `contains` passes a row whose cell contains `text`, ignoring case; `not-contains` passes the others. `text` is one
  phrase, trimmed.
- A filter with no values chosen, or a blank `text`, is not applied.
- `total` counts the data rows of the file, `kept` those that pass; the header is in neither.

### `src/csv/read.ts`, `src/csv/separator.ts` (header row)

```ts
/** How a CSV file is read; `headerRow` is the row that heads the table, counting the rows with text from 1. */
type CsvSettings = { separator: Separator; encoding: Encoding; headerRow: number };

/** The most rows from the top of a file among which the header row is looked for and chosen. */
const HEADER_ROW_CHOICES = 20;

/** The header row of a file: the first of its top rows with as many cells as most rows of the file have. */
function detectHeaderRow(rows: string[][]): number;

/** `lead` is the top rows of the file as they are, for the choice of the header row. */
function readCsv(
  bytes: Uint8Array,
  passed?: Partial<CsvSettings>,
): { rows: string[][]; settings: CsvSettings; lead: string[][] };
```

- `rows` starts at the header row: the rows above it are not read, counted, or imported.
- `detectHeaderRow` takes the number of cells most rows of the file have (of two as common, the larger) and gives
  the first of the top 20 rows with that many cells; row 1 when none of them has.
- A passed `headerRow` is used as it is; one beyond the file reads no rows.
- The separator is detected with the header found the same way: the separator whose header has at least two cells
  and the most of the 10 rows after it split like it. The order on a tie and the fallback to comma do not change.
- Empty lines are skipped as today, so rows are counted without them.

### Import wizard (`src/components/data/import`)

Steps: **1 Upload → 2 Map → 3 Filter → 4 Confirm → 5 Result**.

`WizardField` gets `amount?: true`: the field whose column the Amount rule reads. `DataPage` sets it on
`original_amount`. A wizard without such a field, or with that field not mapped to a column (not imported, or a value
set by hand), shows no Amount rule.

Map gets a third file setting, **Header row**, after Separator and Encoding in the same row: a dropdown of the top
rows of the file that have a row after them, 20 at most, each named by its number and its cells (`3: Date, Amount,
Kind`). The detected row is selected. Choosing another reads the file again from that row and maps from scratch,
like a new separator; a new separator or encoding keeps the chosen row.

New `FilterStep`:

- **Amount**: a dropdown of the six rules, `As is` at first. Labels: `As is`, `Absolute`, `Only negative`,
  `Only positive`, `Non-negative`, `Non-positive`.
- **Filters**: none at first. **Add filter** adds a line: the column (a dropdown of every column of the file, mapped
  or not), the condition, the value, and a button that removes the line.
  - Conditions `is one of` and `is not one of` are offered only for a column with at most 50 distinct values; their
    value is a multi-select of those values, a blank one shown as `(blank)`.
  - Conditions `contains` and `does not contain` are offered for every column; their value is a text field for one
    phrase.
  - A new line takes the first column, and `is one of` when that column allows it, else `contains`. Changing the
    column to one that does not allow the condition changes the condition to `contains` and clears the value.
- A line under the filters, updated on every change: `128 of 540 rows will be imported`.
- **Back** returns to Map, **Next** goes to Confirm. With no row to import, Next stays on Filter and the line
  becomes an error: `No rows match the filters`.

Other steps:

- **Confirm** previews the first 5 rows that pass, with the sign handled, and shows the same count line.
- **Import** sends the rows that pass.
- **Result** adds a line after the counts when rows were left out: `412 rows filtered out`.
- Back and Next between Map, Filter, and Confirm keep the mapping, the values set by hand, the Amount rule, and the
  filters. Reading the file again (another file, separator, or encoding) clears them, as it clears the mapping today.
- Filters are not kept after the wizard closes.

### Dialog width

`Dialog` gets `size?: 'standard' | 'wide'`: 512px as today, or 640px. The import wizard is `wide`; every other dialog
keeps 512px. Both stay within the window width, as today.

## Data model

No change.

## Module shape

```
src/
  csv/filter.ts                              # new: AmountSign, ColumnFilter, distinctValues, filterRows
  csv/header.ts                              # new: HEADER_ROW_CHOICES, detectHeaderRow
  csv/read.ts, separator.ts, types.ts        # headerRow in the settings, the rows from the header, lead
  csv/index.ts                               # exports them
  components/base/Dialog.tsx                 # size
  components/data/import/FilterStep.tsx      # new
  components/data/import/ImportWizard.tsx    # the Filter step, its state, the filtered rows
  components/data/import/ConfirmStep.tsx     # previews the rows it is given, with the count line
  components/data/import/ResultStep.tsx      # the "filtered out" line
  components/data/import/MapStep.tsx         # WizardField.amount, the Header row setting
  pages/data/DataPage.tsx                    # marks original_amount as the amount field
  gallery/pages/ImportWizard.tsx             # the Filter step and the wide dialog
```

No new folder.

## Boundaries

- [src/README.md](../../src/README.md): `csv/` holds pure functions, so the filter and the sign handling live there
  and are tested without React; `components/` knows nothing about the app, so the wizard learns which field is the
  amount from a prop; a new state of a component is added to the gallery in the same commit.
- The backend rule "the original amount must be 0 or greater" stays as it is, for import and for manual entry: the
  wizard only changes what it sends.
- Behavior goes to [user-interface.md 4.5](user-interface.md#45-csv-import-wizard) and the dialog width to its sizes
  in section 1; [import.md](../import.md) describes the backend and does not change.
