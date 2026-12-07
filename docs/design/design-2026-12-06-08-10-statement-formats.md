# Statement Formats

Status: Approved (2026-12-06)

## Problem

Every import of a statement is set up by hand: the header row, the columns, the filters, the sign of the amount.
A file whose rows are of several kinds (a trade and its fee, money out and money in) needs several imports of the
same file, each set up again. A statement format keeps that setup once per kind of file of an institution; the
wizard recognises the format of a file and imports it in one go, every kind of row by its own step.

Built after Statement Imports: one file is one statement import, whatever the number of its steps.

## Stages

1. **Prototype in the gallery** (built and reviewed). The wizard of statements and the format editor on real
   components, with sample files and formats kept in memory. No service, no table, no page.
2. **Storage and services.** The tables, the services, the page Statement Formats, export and import of
   formats, account identifiers, and the wizard of statements on the page Transactions.

## Terms

- **Statement format**: how the files of one kind of one institution are read: where the table starts and one or
  more steps; a row no step takes is not imported. An institution has any number of formats, one per layout its
  files had over time.
- **Step**: one named reading of the file, with everything Map and Filter of the wizard hold: the rows it takes,
  the column of each field, the values set by hand, the account among them, and the sign of the amount. A row
  taken by several steps gives a transaction per step.
- **Account identifier**: a value the statements of an institution use for an account: the last four digits of
  a card, a full number, a name such as `E-Money`.

## Public interface, stage 1

### `src/csv/format.ts` (new, pure)

```ts
/** A filter on a column, named by its header. A blank cell is `''`; a cell of a dash alone is blank. */
type FormatFilter =
  | { column: string; condition: 'one-of' | 'not-one-of'; values: string[] }
  | { column: string; condition: 'contains' | 'not-contains'; text: string };

type FormatStep = {
  name: string;
  /** The rows the step takes; none takes every row. */
  filters: FormatFilter[];
  /** Header -> field key of a transaction, `account_number` included. */
  columns: Record<string, string>;
  /** Values set by hand, by field: a currency, a direction, an account. */
  fixed: Record<string, string>;
  /** What the step does with the sign of the amount: `AmountSign` of the wizard. */
  sign: AmountSign;
};

type StatementFormat = {
  name: string;
  institution_id: number;
  /** The account of the file, as the account field holds it; none while the rows name their accounts. */
  account?: string;
  /** The header names of the table, as the file the format was made from has them. */
  header: string[];
  steps: FormatStep[];
};

type StoredFormat = StatementFormat & { id: number; last_used_at: number | null };

/** The formats whose every assigned and filtered column is in a header row of the file, the one used last first. */
function fittingFormats(lead: string[][], formats: StoredFormat[]): { format: StoredFormat; headerRow: number }[];

type StepRows = {
  name: string;
  /** Header first; the rows the step takes, with the sign of the amount handled and the values set by hand as columns. */
  rows: string[][];
  columns: Record<string, string>;
};

/** The field keys a format reads in a special way, as the page passes them: the amount, for its sign, and the currency. */
type FormatKeys = { amount: string; currency: string };

/** Reads a file by a format. `untaken` holds the rows no step takes, header first. */
function applyFormat(
  rows: string[][],
  format: StatementFormat,
  keys: FormatKeys,
): { steps: StepRows[]; untaken: string[][] };
```

- **Header names** are compared ignoring case, surrounding spaces, and text in round brackets, so
  `Card currency amount, (USD)` of one file is `Card currency amount, (UAH)` of another. Two headers of one file
  that differ only in their brackets are compared whole.
- **Header row**: the row of the top 50 that has every column the steps assign and every column they filter by, so
  more or fewer rows above the table do not matter; a file without such a row does not fit, and a format that
  assigns no column fits no file.
- **Currency of a step**: a step that maps no currency and sets none takes the currency code in the brackets of
  the header its amount is mapped from, read from each file anew.
- **Money out and money in**, or debit and credit, are two steps, each with its filter and its sign; a row with a
  fee is a step for the operation and a step for the fee:

```ts
{ name: 'Money out', filters: [{ column: 'Money out', condition: 'not-one-of', values: [''] }],
  columns: { 'Money out': 'amount', Date: 'date' }, fixed: {}, sign: 'invert' }
{ name: 'Money in', filters: [{ column: 'Money in', condition: 'not-one-of', values: [''] }],
  columns: { 'Money in': 'amount', Date: 'date' }, fixed: {}, sign: 'as-is' }
```

### `StatementWizard` (new, `components/data/import`)

The wizard of Transactions. It is built from the steps of `ImportWizard`, which the other pages keep as it is.

```ts
type StatementWizardProps = {
  fields: WizardField[];
  /** Every stored format, of every institution: the file says which fits. */
  formats: StoredFormat[];
  /** `mode`: the key of the mode whose groups Map of a step shows for the institution (stage 2). */
  institutions: { id: number; name: string; mode?: string }[];
  /** The modes of Map, each with its groups of fields (stage 2). */
  modes?: ImportMode[];
  /** Groups of fields of which every step gives one while the file has no account: the fields of the account. */
  oneOf?: FieldGroup[];
  onImport: (steps: StepRows[], more: StatementMore) => Promise<StatementOutcome>;
  /** Stores a new format, or with `id` replaces that one. */
  onSaveFormat: (format: StatementFormat, id?: number) => Promise<{ ok: true } | { ok: false; message: string }>;
  onDownload: (kind: DownloadKind, rows: string[][]) => Promise<DownloadOutcome>;
  onClose: () => void;
  confirmFields?: ConfirmField[];
  /** What the dates of Preview start with, for the rows of the steps; asked each time Preview opens from Steps. */
  confirmValues?: (steps: StepRows[]) => Promise<Record<string, string>>;
  file?: File;
};
```

```
Upload -> Format -> Steps -> Preview -> Result

Format
  +---------------------------------------------------------+
  | Format (found)                             Institution  |
  | [ Monobank card 2026      v ]                 Monobank  |
  | Account                                                 |
  | [ From the rows                                     v ] |
  +---------------------------------------------------------+
  [ File: monobank-2026-03.csv ]
  Separator [ Comma v ]   Encoding [ UTF-8 v ]   Header row [ 3: Date, ... v ]
  Preview (first 5 rows)
                                                   [ Back ] [ Next ]

Steps
  Step         Account            Rows   In other steps
  Operations   Black card (file)   142        9          (edit) (delete)
  Fees         Savings               9        9          (edit) (delete)
  Cards        From the rows        12        0          (edit) (delete)
  [ + Add step ]
  Unmatched Rows Preview (first 5 rows)                  [ Download ]
  (the rows no step takes, every column of the file)
  3 rows are not taken by any step
                                                   [ Back ] [ Next ]

A step:   1 Map -> 2 Filter -> 3 Preview  [ Done ] back to Steps, with the new counts

Preview
  Operations Preview (first 5 rows)   142 rows to import
  Fees Preview (first 5 rows)           9 rows to import
  Unmatched Rows Preview (first 5 rows)        3 rows are not taken by any step
                                                   [ Back ] [ Import ]

Result
  per step: imported, updated, changed, duplicates, failed
  no format was used:      Format [ Monobank 2 ]  [ Save format ]
  the format was changed:  Monobank card 2026 was changed  [ Update ] [ Save as new ]
```

- **Fields**: the flags `amount`, `currency`, `institution`, and `account` of `WizardField` name the fields a format
  reads in a special way, at most one field each; `ImportWizard` of the other pages ignores the last three.
- **Height**: the whole dialog, its header and footer included, is at least 300px high on every step of the wizard,
  of the editor, and of the step view, which the smallest window of the app (600 x 400) has room for; a taller step
  makes it taller, up to the window, and scrolls in it. Steps keeps no room for the details of its steps: opening a
  step makes the dialog as tall as it needs.
- **Steps of the indicator**: the step that shows the rows to import is named Preview in the wizard, in the editor,
  and in the step view; its buttons keep their names (Import, Save, Done), and `ImportWizard` keeps Confirm.
- **One flow** for every file, with a format or without: the steps of a file are set up only on Steps. The Format,
  Steps, and Preview steps are the components of the format editor. Back works on every step and keeps what was
  set; Upload then has Next, back to Format as it was.
- **Format**: one fitting format is applied; several are offered, the one used last first. The list always has
  `No format`, which starts with no step. Choosing another format replaces the steps with those of that format;
  `No format` keeps the institution and the account of the format left.
- **Format**, **Institution**, and **Account** sit in one block with a border on the muted surface. Format and
  Institution share its first row half and half: the label Format with the green badge `found` after it while a
  format is applied, and the dropdown under them; the institution on the right as text, a muted label over the icon of
  its kind and its name in the Label style. The Institution and Account dropdowns show icons in their options, as
  the same choices do elsewhere in the app; the wizard takes them with `institutions` and from the control of the
  account field. Without a format the institution is a dropdown in that place, which Next asks (`Institution is
required`). Account is under them, as wide as the block. Map of a step has no institution: it is the one of
  Format, for every step.
- **Account** of the file is optional, with the hint `Used for rows that get no account from their step` under it in
  Caption style, `text-muted`. Its dropdown starts on the option `From the rows`, first in the list, which is
  no account of the file. The wizard gives the control of the account field `none: 'From the rows'`, and the
  control offers it as its first option. A format applied sets it. The account of a row is the one its step sets in Map by Set a
  value, else the one its account number column names, else the account of the file: the step wins over the file.
  While the account of the file is `From the rows`, every step has to give one of the fields of each group of
  `oneOf`, which the page passes as for `ImportWizard` (Transactions: the account and the account number): Map of a
  step shows `Please map at least one account field: Account, Account Number` and Next stays; Steps marks such a
  step with a danger icon, `Maps no account`, and Next stays with `Step "Fees" maps no account`. An account of the
  file lifts the check; going back to `From the rows` brings it back for the steps already there.
- **File**: under the block, `File: name.csv`, which picks another file and starts again on Format; then Separator,
  Encoding, and Header row, which read the file again (the steps keep their columns, which they name by header),
  and `Preview (first 5 rows)` of the file as read. Map has no settings of the file.
- **Steps**: the steps list, one component with the format editor. Per step the rows it takes and how many of them
  another step takes too. An Account column, between Step and Rows, shows the account the rows of the step get: the
  short name of the step's own account, `From the rows` for a step that reads it from a column, the account of the
  file marked `(file)`, or the empty value for a step with none (the one marked under the rule of the account). The
  short name comes from `short` of the control of the account field; a name longer than the column is cut, whole in
  a tooltip. Edit and Delete are icon buttons, as in the rows of a data table. A chevron before the name of a step
  (`ChevronRight`, `ChevronDown` while open); a click on the row, or Enter on it, opens under it what the step holds,
  as a row of a breakdown table of the reports opens. Under the row, on its tint, two panels across it, one under the
  other, each on `surface` with a border: a bar with the title (`MAP`, `FILTER`) and the full count on the right (`3
columns`, `0 filters`), the lines, and a strip under them. Map: a line per column, the header of the file on the
  left (`text-secondary`) and the field on the right (Label style, `text-heading`); the strip `Set:` with a pill per
  value set by hand (`Currency = UAH`), only when there is one. Filter: a line per filter, the column on the left
  (Label style) and the condition with its values on the right (`is one of Card, Transfer`; `is empty`, `is not
empty` for the blank value alone), or `No filters: takes every row`; the strip `Sign:` with a pill of the rule,
  always. One step is open at a time; Edit and Delete do not open it. `In other steps` shows the empty value for 0. The
  open row (`ExpandedRow`, `expandableRowClass`) is part of `components/base`, which the report tables use too. With no step the table
  shows the empty state of the tables of the app, `No steps yet`, and a warning says `Add at least one step`; Next
  turns it into an error and stays. Next with no row in any step says `No step
takes a row of the file`.
- **Add step** opens the step view of a new step with the name `Transactions` and the columns whose header is the
  key, the name, or an alias of a field Map shows mapped to it, as `ImportWizard` maps a file (of the fields of the
  mode of the institution, with modes), which a file of one
  step keeps; it is changed on Map, whose Step name has the placeholder `Enter step name` (`Name is required`,
  `A step with this name already exists`).
- **Unmatched rows**: under the steps list, while there are rows no step takes, the section `Unmatched Rows Preview (first 5 rows)`
  with Download to the right of its heading, the first 5 of those rows with every column of the file, and under them
  a muted line with their total, `25 rows are not taken by any step`. Without such rows there is no section.
- **A step** opens in the step view of the format editor: Map with the step name on top, Filter, and Preview, under
  an indicator of those three in place of the steps of the wizard; leaving it brings the wizard's indicator back on
  Steps. Next of Map asks every required field, as the import needs them. Every change is kept for this import only;
  the stored format changes on Update.
- **Preview** shows every step under one heading, `Operations Preview (first 5 rows)`, with the count of its rows,
  `25 rows to import`: the table shows only what is imported, and a step that takes no row shows the empty state of
  a table, `No rows`, under its header, as every preview does. Its dates, such as the period of the statement, start
  with what the page gives for the rows of the steps (`confirmValues`), as in `ImportWizard`. Then the section of unmatched rows as on Steps, without Download;
  nothing when every row is taken. `ImportWizard` of the other pages
  keeps its Confirm.
- **Saving** is offered when the import stored or matched at least one row. Duplicates do not hide it. The name
  starts as the institution, with a number when taken. Update replaces the format that was applied. A format holds
  the account of the file when one was chosen.
- A format applied without a change offers nothing; a change of its institution, its account, or its steps is a
  change.

### `FormatEditor` (new, `components/data/import`)

Creates and edits a format without importing anything, on the steps of the wizard without Upload and Result: the
same Format, Steps, and Preview components.

```
Format -> Steps -> Preview

Format
  +---------------------------------------------------------+
  | Format name                        Institution          |
  | [ Monobank card 2026        ]      [ Monobank         v ] |
  | Account                                                 |
  | [ From the rows                                     v ] |
  +---------------------------------------------------------+
  [ Open a sample file ]           or   [ File: monobank-2026-03.csv ] (delete)
  Columns [ Date and time, ... ]   or   Separator, Encoding, Header row, Preview (first 5 rows)
                                                   [ Cancel ] [ Next ]

Steps    the steps list of the wizard                [ Back ] [ Next ]
Preview  the previews of the wizard                  [ Back ] [ Save ]

A step:  1 Map -> 2 Filter -> 3 Preview  [ Done ] back to Steps
```

- **Format name** in place of the Format dropdown, with the placeholder `Enter format name`; **Institution** a dropdown;
  **Account** of the file with `From the rows`, as in the wizard: a format holds the account of the file when one is
  chosen. Next asks the name and the institution (`Name is required`, `Institution is required`).
- **Columns** are typed or pasted as the header row of a file while there is no sample file. Map of a step offers
  them.
- **A sample file** is optional. The button reads `Open a sample file`, and with a file `File: name.csv`, followed by
  the delete icon of Filter, which removes it. With it Format shows Separator, Encoding, Header row, and `Preview (first 5 rows)`
  in place of Columns, and Steps, Map, Filter, and Preview show its rows and counts as in the wizard; the section of unmatched rows shows its
  rows, with Download. Without it the counts show the empty value.
  It is never imported and never stored.
- **Steps**: as in the wizard; with no step, `Add at least one step` as a warning, and as an error after Next.
- **A step** opens in the step view the wizard shares, on its own step indicator: Map, Filter, Preview. Next of Map
  asks the date and the amount, as in the wizard. Preview shows the rows the step takes as the wizard's Preview does;
  without a sample file it shows the empty state `The preview is available only with a sample file.` (a `FileText`
  icon over the text, as `No rows`).
- Without a file a filter takes typed values and shows no count of rows.
- **Account of a row**: the same `oneOf` as in the wizard while the format has no account of the file: Map of a step
  and the marks of Steps as in the wizard, and Save with `Step "Fees" maps no account`.
- **Preview**: the previews of every step and of the rows no step takes, or, without a sample file, the empty state
  `The preview is available only with a sample file.` Save gives the format; a step that maps no date or amount stops it with
  `Step "Fees" maps no amount`, and a failed save shows its message.

### Gallery

- `Statement wizard`: a scenario switch over sample files kept in the gallery: a format fits, two formats fit, no
  format, rows no step takes, a currency in a header, money out and money in, a row with a fee. Formats saved in
  the wizard stay until the page reloads, so a saved format is found by the next scenario.
- `Format editor`: laid out as `Statement wizard`: a switch of the format (new or stored) and of the sample file,
  Open editor, and the screens of the steps list under them.
- The outcome of an import is made up by the gallery from the rows of each step.

## Public interface, stage 2

### `StatementFormatService` (new, `window.api.statementFormats`)

```ts
class StatementFormatService {
  /** Name, institution, number of steps, last use; search by name, filter by institution. */
  list(options): { items: StatementFormatRow[]; total: number };
  /** Every format, whole, for the wizard. */
  all(): StoredFormat[];
  get(id: number): StoredFormat | undefined;
  create(format: StatementFormat): Result<StoredFormat>;
  update(id: number, format: StatementFormat): Result<StoredFormat>;
  batchDelete(selection): Result<DeleteCounts>;
  /** The selected formats as JSON; an institution and an account are written by name. */
  exportFile(selection): Promise<Result<SaveOutcome>>;
  /** Reads a formats file. A stored name is replaced only with `replace`; without it such formats are answered in `existing` and nothing is stored. */
  importFile(
    text: string,
    options?: { replace?: boolean },
  ): Result<{ imported: number; replaced: number; existing: string[] }>;
}
```

- `create` and `update` check what Save of the editor checks: a name, an institution, at least one step, a date
  and an amount in every step, and, while the format has no account, an account or an account number in every
  step. The service does not trust the editor for it: a formats file goes the same way.
- `account` of a format is the id of an account as text, as the account field holds it; it is stored as
  `account_id` and has to be an account of the institution of the format.
- A stored format is read whole and replaced whole.

Issues: those of the editor, and `A format with this name already exists`, `Institution "X" is not found`, and
`Account "Y" is not found` for a formats file.

### `TransactionService.importStatement`

```ts
importStatement(steps: StatementStep[], options: StatementImportOptions): Result<StatementImportResult>;

/** `StepRows` of `src/csv`: header first; the values set by hand are columns of the step. */
type StatementStep = { name: string; rows: string[][]; columns: Record<string, string> };
type StatementImportOptions = {
  // as today (`institution_id`, `account_id` of the file, `file_name`, `period`, `unknownAccounts`), without
  // `columns`, and:
  format_id?: number;
};
type StatementImportResult = {
  // the totals as today, and:
  steps: { name: string; imported: number; updated: number; changed: number; duplicates: number; failed: number }[];
};
```

- One call is one database transaction and one statement import, with a statement per account of any step.
- **Account of a row**: the account its step sets (a column of the step mapped to `account_id`), else the account
  its `account_number` cell names, else `account_id` of the options. A row left without one fails with `Account is
required`. An account a step sets has to be of the institution, as the account of the file. An account a step
  sets may be deleted later: the import by that format then fails with `Step "EUR card": the account no longer
exists`, the wizard and the editor show the account of that step empty, and Export JSON leaves it out.
- `statementDates` takes the steps too and gives the earliest and the latest date of all their rows.
- **Account by number**: a cell names the account of the institution that has it as an identifier, compared
  ignoring case and spaces, or whose identifier of four digits ends the digits of the cell. Unknown values are
  reported and created as today; a created account gets the value as its identifier.
- **Duplicates** are found against the transactions stored before the call. Rows of one call are never
  duplicates of each other, in one step or across steps.
- `format_id` sets the last use of the format.

### Accounts and institutions

- `AccountService`: an account has `identifiers: string[]`, unique within its institution
  (`Identifier "1234" is used by account "Black"`). `last_four` stays for display and is always among them.
  Export and import of accounts get the column `identifiers`, `1234; 9012`.
- `InstitutionService.relations` adds `statement_formats`; an institution with formats is not deleted.
- `DataTransferService`: Export All writes `statement_formats.json` and Import All reads it after the accounts,
  skipping stored names. Remove All Data deletes the formats.

### Page Transactions

- Import opens `StatementWizard` in place of `ImportWizard`: `formats` from `statementFormats.all()`, read again
  after a format is saved; `institutions` with the icon of their kind; `oneOf` with the account and the account
  number; `confirmFields` and `confirmValues` of the period as today, over the steps.
- `onImport` takes the institution and the account of the file out of what the wizard hands (the institution as a
  value set by hand in every step, the account in `more`) and sends them as `institution_id` and `account_id` of
  the options, with `formatId` as `format_id`.
- The control of the account field offers `none` first when the wizard asks for it, and gives `short`, the short
  name of an account, for the steps list. It lists the accounts of the institution chosen on Format.
- `onSaveFormat` is `create`, or `update` with the id of the applied format.
- The remembered setup of the last import is not used on this page: a saved format takes its place.
- **Field groups by mode.** Map of a step shows the fields in the groups of today: Account, Main, and Other, where
  Main is what a statement of that kind mostly has (the fields of a trade for Broker and Crypto). The page gives
  the wizard and the editor the modes Bank, Broker, and Crypto (`modes`, as `ImportWizard` takes them) and the mode
  of each institution by its kind: bank, broker, exchange. The mode is the one of the institution chosen on
  Format, the same for every step, so Map has no toggle of modes; another institution regroups the fields and
  keeps what the steps map. A format stores no mode: it follows its institution.

### Page Statement Formats

In the section Statements, after Statements: name, institution, account, steps, last used. Add and Edit open the
format editor (`FormatEditor`, with `onSave` as `create` or `update`); Rename, Delete, Export, Import (a formats
file; a stored name asks `Replace 2 formats?`).

## Data model

Stage 2, one migration.

**`statement_formats`** (new)

| Column           | Type    | Notes                             |
| ---------------- | ------- | --------------------------------- |
| `id`             | integer | primary key                       |
| `name`           | text    | not null, unique ignoring case    |
| `institution_id` | integer | not null, references institutions |
| `account_id`     | integer | references accounts               |
| `header`         | text    | not null, JSON array              |
| `steps`          | text    | not null, JSON array of steps     |
| `last_used_at`   | integer |                                   |

A format is stored and replaced whole, so its steps are one JSON value.

**`account_identifiers`** (new): `account_id` integer not null, references accounts, cascade; `value` text not
null; unique on (`account_id`, `value`). The migration adds the `last_four` of every account as its identifier.

## Module shape

Stage 1:

- `src/csv/format.ts` (new).
- `src/components/data/import`: `StatementWizard.tsx`, `StepsStep.tsx`, `FormatEditor.tsx` (new); `ResultStep.tsx`
  (the counts per step and the saving of a format).
- `src/gallery/pages/StatementFormats.tsx` and its sample files (new), `src/gallery/registry.ts`.

Stage 2:

- `electron/db/schema/statementFormats.ts`, `accountIdentifiers.ts` (new).
- `electron/services/statement-formats.ts` (new); `transactions.ts` (steps, account by identifier),
  `accounts.ts`, `institutions.ts`, `data-transfer.ts`, `electron/ipc/contract.ts`.
- `src/pages/StatementFormatsPage.tsx` (new), `TransactionsPage.tsx` (the wizard of statements, the control of the
  account), `src/pages/data/DataPage.tsx` (a page may give its own import dialog), `AccountsPage.tsx`
  (identifiers), `src/layout/menu.ts`.
- `docs/design/user-interface.md`: the wizard of statements, the format editor, and the page Statement Formats.
- `tests/fixtures/statements/`: sample files with invented people, accounts, and amounts, one per case of a
  layout. Their formats are written in the tests.

## Boundaries

- A format is applied in `src/csv`: pure functions, no React, no `window.api`. The wizard previews and imports
  with the same code; the main process stores formats and gets the rows of each step.
- `components/data/import` knows nothing about the app: formats reach the wizard and the editor as props, and
  saving one is a callback. The types of a format are those of `src/csv`; the service stores the same shape.
- Services never import `electron`: `exportFile` gets the save dialog as the other exports do.
- Formats are data of the user, as the records are: they live in the database, so a backup holds them, and
  they travel as a JSON file the user exports. The repository holds no formats of real institutions.
- Files are read as CSV, as today. A statement the bank gives as `xls` or `xlsx` is saved as CSV before it is
  imported.
- New rule: a row of a statement becomes a transaction only through a step; nothing else decides which rows of
  a file are operations.
