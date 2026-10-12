Status: Approved (2026-10-12)

# Design: Import formats

Status: Approved (2026-10-12)

## Problem

Files exported from other apps write dates and numbers in their own formats (`10.03.2026`, `1 234,5`), and their column names differ from field names. Today import accepts only `YYYY-MM-DD`, `.` decimals, and headers equal to field names, so such files have to be fixed by hand before every import. Import should detect the date and number format of the file on its own, accept an explicit format and column mapping, and still report failed rows exactly as they were in the file.

## Public interface

`ImportService.import` (in `electron/services/core/service.ts`) takes options:

```ts
type NumberFormat =
  | { decimal: '.'; group: '' }   // 1234.5   (default)
  | { decimal: '.'; group: ',' }  // 1,234.5
  | { decimal: ','; group: '' }   // 1234,5
  | { decimal: ','; group: ' ' }  // 1 234,5
  | { decimal: ','; group: '.' }  // 1.234,5
  | { decimal: '.'; group: ' ' }  // 1 234.5
  | { decimal: '.'; group: "'" }; // 1'234.5

type ImportOptions<TFields> = {
  dateFormat?: string;                                   // dayjs format, e.g. 'DD.MM.YYYY'
  numberFormat?: NumberFormat;
  columns?: Partial<Record<string, keyof TFields & string>>; // file header -> field key
};

import(data: string[][], options?: ImportOptions<TFields>): ImportResult;
```

- The first row of `data` is always the header.
- `columns` maps a file header to a field. A header not listed in `columns` maps to the field with the same name, as today. Headers that match no field are ignored. When two columns land on the same field, the last one wins, as today.
- `dateFormat` and `numberFormat` are each guessed when not passed. Passing one turns guessing off for that one only.
- `ImportResult` gains `dateFormat: string` and `numberFormat: NumberFormat`: the formats actually used, passed or guessed.
- `errors` keeps the file's own header and raw rows plus the `Error` column, whatever `columns` says.
- `seed` passes `YYYY-MM-DD` and `{ decimal: '.', group: '' }` explicitly, so it never guesses.
- `import` logs the formats it used: `log.info('Import formats: date DD.MM.YYYY (guessed), number decimal "," group " " (passed)')`. `seed` does not add this line.
- Export is unchanged: always `YYYY-MM-DD` and `.` decimals, header is field keys.

### Parsing during import

- A date cell in `YYYY-MM-DD` that is a real calendar day is always accepted. Any other value is parsed strictly with `dateFormat` and stored as `YYYY-MM-DD`. Formats with a time part keep the date only.
- A number cell is parsed strictly with `numberFormat`: an optional leading minus (`-` or `\u2212`), digits, optional groups of exactly 3 digits after the first 1-3, optional decimal part. A space group also accepts no-break spaces (`\u00A0`, `\u202F`). A negative value then fails `PositiveNumberField` with its positive-number message. Other dashes, a trailing minus, and parentheses are not read as numbers.
- A value that does not parse fails its row with `Invalid date: 32.01.2026. Cannot recognize the date format` or `Invalid rate: 1.2.3. Cannot recognize the number format`, starting with the field name like other validation messages. The message does not name a format, since the format may have been guessed wrong.
- Create and update keep their current validation and messages (`Invalid date: ... Expected format: YYYY-MM-DD`).

### Guessing

Pure functions `guessDateFormat(values: string[]): string` and `guessNumberFormat(values: string[]): NumberFormat`.

- `import` applies `columns` first, then guesses from the first field of the type (a `DateField`, a `PositiveNumberField`), in `fields` order, that is present in the file and has a non-empty value. Other columns of the same type use the same format.
- Sample: unique non-empty trimmed values in order of appearance. Above 1000, the first 500 plus the last 500.
- Each candidate parses the sample strictly. A candidate counts only if it parses more than half of the sample. Among those, the one parsing the most values wins.
- Date ties are broken by score, as in TheCapital's `dateGuesser.ts`: earlier (more popular) candidate, parsed dates in ascending or descending order, earliest year >= 2020, year range <= 5. Candidates are the same: the popular list, then formats generated from separators `-`, `/`, `.`.
- Number ties are broken by the order of `NumberFormat` above: `1,234` alone reads as 1234, `1.234` alone as 1.234.
- No candidate passing the threshold: the default (`YYYY-MM-DD`, `{ '.', '' }`); the rows then fail with the messages above.

## Data model

No changes.

## Module shape

No new domain. All in `electron/services/core/`:

- `formats.ts` (new): `NumberFormat`, `Formats = { dateFormat, numberFormat }`, defaults, candidate lists, sampling, `guessDateFormat`, `guessNumberFormat`. Pure, no service or zod imports.
- `parse.ts`: `parseDate(format)` and `parseNumber(format)` zod preprocessors.
- `fields.ts`: `Field.schemaImport` becomes `schemaImport(formats: Formats)`; `DateField` and `PositiveNumberField` build their import schema from it. Other fields ignore it.
- `service.ts`: `ImportService.import(data, options)`, column mapping, format resolution, logging; `importSchema(formats)` per call.
- `errors.ts`: `errorUnrecognized(kind: 'date' | 'number', value)`.

`dayjs` (already a dependency) with `customParseFormat` parses dates; it is used in `formats.ts` and `parse.ts` only.

## Boundaries

- Fields own parsing of their type (README: `fields.ts` owns validation). `ImportService` knows field types only to pick the column to guess from.
- Logging follows the README rule: one direct `log.info` where import runs, no wrappers.
- Seed files stay `YYYY-MM-DD` / `.`; `npm run test:seed` keeps checking them, and `seed` never depends on guessing.
- Tests stay at service level: guessing is pinned through `RateService.import` results (`dateFormat`, `numberFormat`, stored rows), column mapping through `CategoryService.import`.
