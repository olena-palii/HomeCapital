Status: Approved (2026-10-12)

# Plan: Import formats

Status: Approved (2026-10-12)

## Reference

[design-2026-10-12-21-45-import-formats.md](../design/design-2026-10-12-21-45-import-formats.md)

## Behaviors to test

Names follow the existing `RateService.import` style: `import <verb> ...`. Rates tests unless noted.

Passed formats:

1. import with dateFormat parses dates in that format and stores them as YYYY-MM-DD
2. import with numberFormat parses numbers in that format
3. import with dateFormat still guesses the number format
4. import without options returns the default formats for an ISO file

Guessed date format:

5. date format guessing, one test per row below, taken from TheCapital `src/utils/dateGuesser.test.ts`

   Each test keeps its old `name`, imports a rates file whose `date` column holds `dates`, and asserts `res.dateFormat` equals `format`.

| name                                                                     | dates                                                                                          | format                |
| ------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------- | --------------------- |
| should guess M/D/YYYY format                                             | `3/23/2022`                                                                                    | `M/D/YYYY`            |
| should guess MM/DD/YYYY format                                           | `12/31/2023`, `01/05/2024`                                                                     | `MM/DD/YYYY`          |
| should guess DD/MM/YYYY format                                           | `31/12/2023`, `05/01/2024`                                                                     | `DD/MM/YYYY`          |
| should guess YYYY-MM-DD format                                           | `2023-12-31`, `2024-01-05`                                                                     | `YYYY-MM-DD`          |
| should guess DD.MM.YYYY format                                           | `31.12.2023`, `05.01.2024`                                                                     | `DD.MM.YYYY`          |
| should guess DD-MM-YYYY format                                           | `31-12-2023`, `05-01-2024`                                                                     | `DD-MM-YYYY`          |
| should guess MMMM D, YYYY format                                         | `December 31, 2023`, `January 5, 2024`                                                         | `MMMM D, YYYY`        |
| should guess D MMMM YYYY format                                          | `10 December 2023`, `5 January 2024`                                                           | `D MMMM YYYY`         |
| should guess YYYY-MM-DDTHH:mm:ss format                                  | `2023-12-31T23:59:59`, `2024-01-05T10:00:00`                                                   | `YYYY-MM-DDTHH:mm:ss` |
| should guess YYYY-MM-DD HH:mm:ss format                                  | `2023-12-31 23:59:59`, `2024-01-05 10:00:00`                                                   | `YYYY-MM-DD HH:mm:ss` |
| should guess D/M/YYYY format                                             | `5/1/2024`, `1/2/2024`                                                                         | `D/M/YYYY`            |
| should guess M/D/YYYY format for multiple dates                          | `12/19/2025`, `12/19/2025`, `12/18/2025`, `12/17/2025`, `12/16/2025`, `12/1/2025`, `1/14/2025` | `M/D/YYYY`            |
| should guess DD/MM/YYYY format for multiple dates                        | `01/12/2023`, `15/03/2024`, `30/11/2024`                                                       | `DD/MM/YYYY`          |
| should guess D/M/YYYY format for single-digit days/months                | `1/2/2023`, `3/4/2023`, `5/6/2023`                                                             | `D/M/YYYY`            |
| should guess M/D/YY format                                               | `1/5/23`, `2/15/23`, `12/25/23`                                                                | `M/D/YY`              |
| should guess YYYY-M-D format with dots                                   | `2023.1.5`, `2023.2.15`, `2023.12.25`                                                          | `YYYY.M.D`            |
| should guess YY-MM-DD format                                             | `23-01-05`, `23-02-15`, `23-12-25`                                                             | `YY-MM-DD`            |
| should return the default format for invalid dates                       | `2023/15/01`, `2023/32/01`                                                                     | `YYYY-MM-DD`          |
| More popular format wins (first in the list): DD/MM/YYYY over MM/DD/YYYY | `01/01/2020`, `01/01/2026`                                                                     | `DD/MM/YYYY`          |
| More popular format wins (first in the list): D/M/YYYY over M/D/YYYY     | `1/5/2024`, `2/1/2024`                                                                         | `D/M/YYYY`            |
| Chronological order wins over popularity                                 | `01/09/2020`, `02/02/2020`, `06/03/2020`                                                       | `MM/DD/YYYY`          |
| Reasonable year range <=5 wins: DD/MM/YY                                 | `01/09/19`, `02/02/18`, `20/03/18`, `06/03/19`, `06/03/19`                                     | `DD/MM/YY`            |
| Reasonable year range <=5 wins: YY/MM/DD                                 | `19/09/01`, `18/02/02`, `18/03/20`, `19/03/06`, `19/03/06`                                     | `YY/MM/DD`            |
| Reasonable year >= 2020 wins: DD/MM/YY                                   | `01/09/21`, `02/02/22`, `20/03/20`, `06/03/23`, `06/03/24`, `06/03/25`, `06/03/26`             | `DD/MM/YY`            |
| Reasonable year >= 2020 wins: YY/MM/DD                                   | `21/09/01`, `22/02/02`, `20/03/20`, `23/03/06`, `24/03/06`, `25/03/06`, `26/03/06`             | `YY/MM/DD`            |

6. import guesses the date format from the first and last 500 unique dates

Guessed number format:

7. import guesses the number format with a space group, including no-break spaces
8. import guesses the number format with a comma group for 1,234
9. import guesses the number format with a dot decimal for 1.234

Unrecognized values:

10. import accepts a YYYY-MM-DD date whatever the date format
11. import rejects a date outside the guessed format with "Cannot recognize the date format"
12. import rejects every date with "Cannot recognize the date format" when no format covers more than half of them
13. import rejects a number outside the format with "Cannot recognize the number format"
14. import rejects a zero rate with the positive-number message

Columns:

15. import with columns maps file headers to fields (categories)
16. import with columns maps unlisted headers to fields of the same name (categories)
17. import with columns reports failed rows with the file's original header and cells (categories)
18. import with columns guesses the date format from the column mapped to date

Seed and logging:

19. seed rejects a non-ISO date instead of guessing its format
20. import logs the date and number formats and whether each was guessed or passed

Existing tests that change:

- `import reports invalid rows in the error table with a reason`: date and rate messages become `Invalid date: 10.03.2026. Cannot recognize the date format` and `Invalid rate: abc. Cannot recognize the number format`.
- `import rejects a rate with a comma as the decimal separator`: a single `41,5` is now guessed as a comma decimal; replaced by behaviors 7-9 and 13.

## Out of scope

- Export options (date and number format, header renaming): export stays `YYYY-MM-DD`, `.`, field keys.
- A `headers: false` option; the first row is always the header.
- Positional column mapping and detecting duplicate header names.
- Currency symbols.
- Expenses entity (next release) and any UI (format picker, column mapping).
- Updating `docs/rates.md` and `docs/categories.md` is done through `document-feature` alongside implementation, not as plan behaviors.
