# Statement Imports

Status: Approved (2026-12-06)

## Reference

[Design](../design/design-2026-12-06-00-15-statement-imports.md)

## Behaviors to test

Built in this order. Each part ends in a commit. The migration `0031_statement_imports` is generated in part 1
and regenerated inside the branch when a later part changes the schema.

### 1. An import is recorded

Owner: `tests/unit/statement-imports/statement-imports.record.test.ts` (new). The tests of
`tests/unit/statements/statements.record.test.ts` that expect no statement for a covered period, and the ones of
the import and export of statements, are removed.

1. `an imported file is listed as a statement import with its file name, institution, and time`
2. `a file with rows of several accounts has one statement per account`
3. `a statement is stored also when a stored statement covers the period`
4. `a file whose rows all fail stores no statement import`
5. `the result of an import names its statement import`
6. `a created transaction is counted as created, and a duplicate is counted nowhere`
7. `a transaction filled by a later file is counted as updated in that import, with the fields before and after`
8. `a new status alone is counted as updated`
9. `a transaction whose stored value the file changes is counted as changed, with the fields before and after`
10. `a transaction has one created row and one row per later import that wrote it`

### 2. The list of imports

Owner: `tests/unit/statement-imports/statement-imports.list.test.ts` (new).

11. `lists the imports newest first with the counts of created, updated, and changed`
12. `names the account of a file with one account and counts the accounts of a file with several`
13. `the period runs from the earliest start to the latest end of its statements`
14. `filters by institution`
15. `filters by a period: an import with a day in the range is kept`
16. `filters by account and by transaction`
17. `searches by file name`
18. `get answers the statements of an import, each with its account, period, and counts`
19. `choices answers the imports newest first with file name and time`
20. `relations answer transactions once per operation that has rows, with its count`
21. `exports the selected imports with the columns of the page`

### 3. Transactions by import

Owner: `tests/unit/transactions/transactions.imports.test.ts` (new).

22. `lists the transactions an import created, updated, or changed`
23. `with an operation lists only the transactions written that way`
24. `an operation without an import filters nothing`
25. `history answers the imports that wrote a transaction, newest first, with each field before and after`
26. `a transaction stored before this release or by Import All has no history`
27. `relations of a transaction count the imports that wrote it`
28. `the summary of the list has money in and money out and no net`
    (`tests/unit/transactions/transactions.list.test.ts`)

### 4. Period of a statement

Owner: `tests/unit/statement-imports/statement-imports.period.test.ts` (new).

29. `widens and narrows the period of a statement`
30. `rejects a period that leaves out a transaction the statement created`
31. `a transaction the statement only updated or changed does not hold the period`
32. `rejects a period that ends before it starts`
33. `the period of the import follows the new period of its statement`

### 5. Undo of an import

Owner: `tests/unit/statement-imports/statement-imports.undo.test.ts` (new).

34. `deleting an import deletes the transactions it created, the import, and its statements`
35. `a created transaction is deleted also when a later import filled or changed it`
36. `a field the import wrote goes back to the value before`
37. `a field a later import wrote again stays, and is counted as kept`
38. `a field the import filled goes back to empty`
39. `an amount that goes back is converted again`
40. `undoCounts answers what a delete would do and changes nothing`
41. `several imports are undone newest first: a field two of them wrote goes back through both`
42. `the transactions of other imports stay as they are`
43. `a failed delete changes nothing`

### 6. Accounts and data transfer

44. `relations of an account count the imports that have a statement of it`
    (`tests/unit/accounts/accounts.references.test.ts`)
45. `deleting the accounts of an import deletes the import left without statements`
    (`tests/unit/accounts/accounts.references.test.ts`)
46. `an import with a statement of another account stays when one of its accounts is deleted`
    (`tests/unit/accounts/accounts.references.test.ts`)
47. `Export All writes statements.csv with one row per import`
    (`tests/unit/data-transfer/data-transfer.test.ts`)
48. `Import All does not read statements.csv, and its transactions have no import`
    (`tests/unit/data-transfer/data-transfer.test.ts`)
49. `Remove All Data deletes the imports and keeps no transaction of them`
    (`tests/unit/data-transfer/data-transfer.test.ts`)

### 7. History section

Owner: `tests/component/data/DetailsPanel.test.tsx`. The section is added to the gallery in the same commit.

50. `shows each entry with its file name, time, and operation`
51. `shows each written field as its name with the value before and after`
52. `shows no section without entries`

### 8. Statements page

Owner: `tests/component/pages/StatementsPage.test.tsx` (new).

53. `shows one row per import with its columns, and the counts as plain numbers`
54. `the menu has Statements after Transactions` (`tests/component/layout/App.test.tsx`)
55. `the year of the header and the institution filter the list, and the search looks in file names`
56. `the details show the accounts of the file, each with its period and counts`
57. `Edit period of an account saves the new period, and shows the issue of a rejected one`
58. `Related Records open Transactions with the import and the operation in its filters`
59. `Delete asks with the three counts and deletes on confirm`
60. `a filter set by a link is shown and is cleared by Clear filters`
61. `the page has no Add and no Import`

### 9. Transactions and Accounts pages

62. `the filter Statement lists the imports newest first with the time on the right`
    (`tests/component/pages/TransactionsPage.test.tsx`)
63. `the filter Operation is shown only with a statement chosen`
    (`tests/component/pages/TransactionsPage.test.tsx`)
64. `the details of a transaction show its history and the link to its statements`
    (`tests/component/pages/TransactionsPage.test.tsx`)
65. `the details of an account link to its statements` (`tests/component/pages/AccountsPage.test.tsx`)
66. `the wizard demo of the gallery labels its fields Statement From and Statement To`
    (`tests/component/data/ImportWizard.test.tsx`, only if a test of the gallery demo exists; otherwise fixed
    without a test)

### 10. Docs

`docs/design/user-interface.md` (the page Statements, the changes of Transactions and Accounts) and the feature
docs are updated with `document-feature`; the changelog and the version with `update-changelog`.

## Out of scope

- Undo of a value a later import wrote again; undo of one transaction apart from its import.
- Filters of Statements by account type or account in the filter panel.
- History for transactions imported before this release.
- Import of statements, and Import All making imports or history.
- Links of transactions to records (Release 3) and coverage (Release 8).
