# Statement Formats, stage 2: storage and services

Status: Approved (2026-12-06)

## Reference

[Design](../design/design-2026-12-06-08-10-statement-formats.md), the sections of stage 2. Stage 1 (the wizard of
statements and the format editor in the gallery) is built on this branch.

## Behaviors to test

Built in this order. Each part ends in a commit on the branch `statement-formats`. One migration for the whole
stage, regenerated when a later part changes the schema.

### 1. Storing a format

Owner: `tests/unit/statement-formats/statement-formats.crud.test.ts` (new).

1. `a created format is read back whole, with its steps`
2. `all gives every format whole, and list gives name, institution, account, number of steps, and last use`
3. `list is searched by name and filtered by institution`
4. `a name that differs only in case is taken`
5. `a format without a name, an institution, or a step is refused with the issue of the editor`
6. `a step that maps no date or no amount is refused and named`
7. `a format without an account whose step sets no account and maps no account number is refused and named`
8. `the account of a format has to be an account of its institution`
9. `update replaces the format whole and keeps its last use`
10. `update with another name renames the format, and a taken name is refused`
11. `batchDelete removes the selected formats`

### 2. Importing by steps

Owner: `tests/unit/transactions/transactions.steps.test.ts` (new). The tests of `importStatement` of today move to
one step through their helper.

12. `two steps of one file are stored as one statement import`
13. `the result counts imported, updated, changed, duplicates, and failed per step`
14. `a row taken by two steps gives two transactions`
15. `rows of one call are never duplicates of each other, in one step or across steps`
16. `a row of a second import that repeats a stored one is a duplicate in its step`
17. `the account a step sets wins over the account of the file`
18. `the account number of a row wins over the account of the file`
19. `a row with no account from its step, its number, or the file fails with Account is required`
20. `an account a step sets has to be of the institution`
21. `a failed step stores nothing of any step`
22. `format_id sets the last use of the format`
23. `undo of the statement import removes the transactions of every step` →
    `tests/unit/statement-imports/statement-imports.undo.test.ts`
24. `statementDates gives the earliest and the latest date over all steps` →
    `tests/unit/transactions/transactions.dates.test.ts`

### 3. Account identifiers

Owner: `tests/unit/accounts/accounts.identifiers.test.ts` (new), unless named.

25. `an account keeps a list of identifiers, and last_four is always among them`
26. `an identifier used by another account of the institution is refused and names that account`
27. `the same identifier is allowed in another institution`
28. `export writes identifiers as "1234; 9012", and import reads them` →
    `tests/unit/accounts/accounts.import.test.ts`
29. `a cell names the account that has it as an identifier, ignoring case and spaces` →
    `tests/unit/transactions/transactions.accounts.test.ts`
30. `an identifier of four digits names the account when it ends the digits of the cell` →
    `tests/unit/transactions/transactions.accounts.test.ts`
31. `an account created for an unknown value gets the value as its identifier` →
    `tests/unit/transactions/transactions.accounts.test.ts`
32. `the migration gives every account its last_four as an identifier` → `tests/unit/db/migrator.test.ts`

### 4. Formats as a file

Owner: `tests/unit/statement-formats/statement-formats.file.test.ts` (new), unless named.

33. `exported formats are imported into a clean database as they were`
34. `the file names an institution and an account by name`
35. `a file with a stored name stores nothing and answers the names`
36. `with replace the stored formats of those names are replaced`
37. `an institution or an account the database lacks is an issue that names it`
38. `a format of the file that the editor would refuse is refused`
39. `an institution with formats is not deleted, and relations count them` →
    `tests/unit/institutions/institutions.references.test.ts`
40. `Export All writes statement_formats.json, and Import All reads it after the accounts, skipping stored names` →
    `tests/unit/data-transfer/data-transfer.test.ts`
41. `Remove All Data deletes the formats` → `tests/unit/data-transfer/data-transfer.test.ts`
42. `a backup restored brings the formats back` → `tests/unit/db/backup.test.ts`

### 5. Field groups by mode

Owner: `tests/component/data/StatementWizard.test.tsx`.

43. `Map of a step shows the groups of the mode of the institution chosen on Format`
44. `another institution regroups the fields and keeps what the steps map`
45. `the format editor shows the groups of the mode of its institution` →
    `tests/component/data/FormatEditor.test.tsx`

### 6. Page Transactions

Owner: `tests/component/pages/TransactionsPage.test.tsx`.

46. `Import opens the wizard of statements, and a file a stored format fits opens with that format found`
47. `the import sends the steps with the institution, the account of the file, the period, and the format`
48. `Account on Format offers From the rows first and lists the accounts of the chosen institution`
49. `Save format on Result stores the format, and the next file finds it`
50. `Update on Result replaces the applied format`
51. `unknown account numbers ask to create the accounts, and the answer runs the import again`

### 7. Page Statement Formats

Owner: `tests/component/pages/StatementFormatsPage.test.tsx` (new), unless named.

52. `the page lists name, institution, account, steps, and last used`
53. `Add opens the format editor, and Save adds the format to the list`
54. `Edit opens the editor with the format, and Save replaces it`
55. `Rename changes the name, and a taken name shows its issue`
56. `Import of a file with stored names asks Replace 2 formats? and replaces them on yes`
57. `the menu has Statement Formats in the section Statements, after Statements` →
    `tests/component/layout/App.test.tsx`
58. `the form of an account takes its identifiers` → `tests/component/pages/AccountsPage.test.tsx`

### 8. Whole files and the release

59. `a sample file of each case of a layout, read by its format and imported, stores the expected transactions` →
    `tests/unit/statement-formats/statement-formats.samples.test.ts` (new), with the files in
    `tests/fixtures/statements/`: rows above the header, another encoding and separator, a footer, a row taken by
    two steps, rows no step takes, a currency in a header, money out and money in, several accounts by identifier.
    Invented people, accounts, and amounts only.
60. `a statement of a sample file is imported by its format through the wizard` → `tests/e2e/app.spec.ts`

No tests:

- `electron/ipc/contract.ts` and the preload for `statementFormats`, covered by the suites of the contract.
- The gallery keeps the entries of stage 1; the page Statement Formats gets its entry.
- `docs/design/user-interface.md`: the wizard of statements, the format editor, the page Statement Formats, the
  identifiers of an account.
- Feature documentation, the changelog, and the version.

## Out of scope

- Moving the other pages to the wizard of statements and removing `ImportWizard` (Release 2a).
- Reading `xls` and `xlsx`.
- Classification of rows, links to records, and rules (Releases 3, 5, 6).
- Formats of real institutions in the repository.
- Tests for moving data of a database of an earlier version, beyond the migration of `last_four`.
