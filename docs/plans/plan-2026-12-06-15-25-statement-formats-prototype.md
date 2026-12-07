# Statement Formats, stage 1: prototype in the gallery

Status: Approved (2026-12-06)

## Reference

[Design](../design/design-2026-12-06-08-10-statement-formats.md), the sections of stage 1.

## Behaviors to test

Built in this order. Each part ends in a commit on the branch `statement-formats`. No service, no table, no page,
no version, and no changelog entry in this stage; no pull request is opened.

### 1. Reading a file by a format

Owner: `tests/unit/renderer/csv/format.test.ts` (new).

1. `a format fits a file whose header row has every column it assigns`
2. `a format with a column the file lacks does not fit`
3. `header names are the same ignoring case, surrounding spaces, and text in round brackets`
4. `two headers of one file that differ only in their brackets are compared whole`
5. `the header row is found below other rows, within the top 50`
6. `of several fitting formats the one used last is first`
7. `a step gets the rows that pass its filters, header first`
8. `a blank cell and a cell of a dash alone pass a filter of the empty value`
9. `a row taken by two steps is in both`
10. `a row no step takes is untaken, and a row a skipped filter takes is skipped and not untaken`
11. `the sign of the amount of a step is handled as in the wizard`
12. `a value set by hand comes as a column of its own with that value in every row`
13. `a step with no currency takes the code in the brackets of the header of its amount`
14. `a step that maps or sets a currency keeps it`

### 2. Steps screen

Owner: `tests/component/data/StatementWizard.test.tsx` (new).

15. `a file one format fits opens on Steps with the format named, its institution, and the rows of every step`
16. `the step indicator reads Upload, Steps, Confirm, Result`
17. `a file two formats fit offers both, the one used last chosen`
18. `choosing another format shows its steps and counts`
19. `Steps shows how many rows are skipped and how many no step takes`
20. `Download of the rows no step takes gives them with the header`
21. `Next with no step, or with no row in any step, stays on Steps with a message`

### 3. Editing the steps of an import

Owner: `tests/component/data/StatementWizard.test.tsx`.

22. `Edit opens Map of that step with its name, its columns, and its values set by hand`
23. `Done on Filter returns to Steps with the new count of the step`
24. `Back from Map of a step returns to Steps and keeps nothing of the edit`
25. `Add step asks a name and opens Map with nothing mapped`
26. `Delete removes a step, and its rows count as not taken`
27. `a step is renamed on its Map`
28. `the account of a step is set in Map by Set a value`
29. `Edit of Skipped opens its filters, and the counts follow them`

### 4. Without a format

Owner: `tests/component/data/StatementWizard.test.tsx`.

30. `a file no format fits opens on Map, with the indicator of today`
31. `No format chosen on Steps opens Map with the columns mapped from scratch`
32. `Add step on Filter opens Steps with the step set so far`
33. `the import of a file without a format sends one step`

### 5. Confirm and Result

Owner: `tests/component/data/StatementWizard.test.tsx`.

34. `Confirm previews the rows of every step under its name`
35. `the import gets the rows and the columns of every step, the account of the file, and the id of the format`
36. `Result shows the counts of every step`
37. `after an import without a format Result offers Save format with the institution as the name`
38. `a taken name gets a number`
39. `Save format saves what the steps held and says it is saved`
40. `after an import with a changed format Result offers Update and Save as new`
41. `Update saves under the id of the applied format`
42. `an unchanged format offers nothing`
43. `an import that stored and matched no row offers nothing`
44. `a save that fails shows its message and keeps the buttons`

### 6. Format editor

Owner: `tests/component/data/FormatEditor.test.tsx` (new).

45. `a new format starts with no step and offers Add step`
46. `the typed columns are the choices of Map of a step`
47. `a stored format opens with its name, institution, columns, and steps`
48. `a sample file fills the columns, and Map and Filter of a step show its rows`
49. `without a file a filter takes typed values`
50. `a step is added, edited, renamed, and deleted`
51. `Save without a name, without a step, or with a step that maps no date or amount shows the issue`
52. `Save gives the format as edited`

### 7. Gallery

No tests: the gallery is checked by clicking through it.

- `src/gallery/pages/StatementFormats.tsx`: the entries `Statement wizard` and `Format editor`.
- A scenario switch over sample files written in the gallery with invented data: a format fits, two formats fit,
  no format, rows no step takes, a currency in a header, money out and money in, a row with a fee, several
  accounts.
- Formats saved in the wizard or the editor stay in memory until the page reloads and are found by the next
  scenario.
- The outcome of an import is made up from the rows of each step, with a switch for duplicates and failed rows.

## Out of scope

- Everything of stage 2: tables, services, IPC, the page Statement Formats, export and import of formats,
  account identifiers, the wizard on the page Transactions.
- `docs/design/user-interface.md`, the changelog, and the version: written in stage 2, after the review.
- Reading `xls` and `xlsx`.
- Any change to `ImportWizard` of the other pages beyond what its shared steps need.
