# Balance Check: balances from transactions, the check, and the coverage

Status: Approved (2026-12-09)

## Reference

[Design](../design/design-2026-12-09-02-45-balance-check.md).

## Behaviors to test

Built in this order. No migration. Nothing is committed until the owner asks.

Every test goes through the services of `createServices`. Transactions are written by importing a statement, start
balances through `accounts`, written balances through `balances.create`. Dates in the examples are bank dates.

### 1. What an account held on a day

Owner: `tests/unit/account-balances/account-balances.test.ts` (its tests of the rule of written balances are
replaced by these).

1. `the balance of an account on a day is its start balance plus its transactions from the date of the start balance to the day`
2. `a transaction on the date of the start balance counts, and one before that date does not`
3. `an account without a start balance starts at 0 and counts all its transactions`
4. `before the date of its start balance an account holds 0 in that currency`
5. `a transaction after the day is not counted`
6. `an ignored transaction counts`
7. `a multi-currency account has an item per currency, each from its own start balance and its own transactions`
8. `a written balance does not change what the account held`
9. `the balance after of the bank does not change what the account held`
10. `an account and currency is in the answer when it has a start balance or a transaction on or before the day, and not otherwise`
11. `the date of an item is the date of its last transaction on or before the day, and of its start balance without one`
12. `an account of the institution Cash is cash, every other account is a bank; a closed account counts; the totals are the sums of the items`
13. `converts at the rate of the day asked; without a rate an amount counts as 0 and is named in unconverted once per account and currency`
14. `onDays gives every day asked, oldest first, each equal to on of that day`
15. `held gives every account and currency with its balance on the day, without conversion`

### 2. Reports read the new rule

The reports are not changed. Their tests set an account balance through the helper `balance` of
`tests/unit/capital-reports/helpers.ts`, which today writes a written balance. The helper is changed to give the
account that balance on that date through a start balance or a transaction, and each test keeps its assertions. A
test whose case exists only under the old rule (the latest record of the year, the fallback to December 31 of the
year before) is deleted. Files: `tests/unit/capital-reports/*.test.ts`,
`tests/unit/comparison-reports/comparison-reports.capital.test.ts`,
`tests/unit/reports-crosscheck/capital.crosscheck.test.ts`,
`tests/unit/reports-crosscheck/comparison.crosscheck.test.ts`.

16. `the capital of a day counts what the accounts held by their start balances and transactions` →
    `tests/unit/capital-reports/capital-reports.on.test.ts`
17. `an account item carries the date of its last transaction` →
    `tests/unit/capital-reports/capital-reports.accounts.test.ts`

The speed tests of `tests/performance/capital-reports.large.test.ts` and
`tests/performance/comparison-reports.large.test.ts` keep their limits; their stored data gets transactions and
start balances in place of written balances.

### 3. Rows of Balance Check

Owner: `tests/unit/balance-checks/balance-checks.list.test.ts` (new).

18. `a row is an account and a currency with its balance on the last day and the date of its last transaction`
19. `an account with a start balance, with a transaction, or with only a written balance is a row; an account with none of them is not`
20. `a multi-currency account has a row per currency`
21. `a closed account is a row by the same rule`
22. `the last day is the end of the period, and today when the period ends later`
23. `without a period the last day is today`
24. `a transaction, a start balance, and a written balance after the last day are not read`
25. `Written is the written balance of the latest date up to the last day, with its date`
26. `written balances of one date are summed`
27. `On that day is the balance on the date of the written balance, not on the last day`
28. `Difference is On that day less Written, at two decimals`
29. `a row without a written balance has Written, Written on, On that day, and Difference empty`
30. `a row without a transaction has no date of a last transaction`
31. `sorted by the institution, the account, then the currency`
32. `sorts by a column asked, amounts by their value and empty cells last`
33. `the filters of institution, account, and status of the account limit the rows`
34. `the filter of coverage limits the rows to the chosen statuses`
35. `With a difference leaves the rows whose difference is not 0.00`
36. `search finds a row by the name of the account, its account number, its IBAN, and the name of its institution`
37. `pages the rows and gives the total of all of them`
38. `a bad option is rejected as on the other lists`

Owner: `tests/unit/balance-checks/balance-checks.export.test.ts` (new).

39. `export gives every row of the list without paging, with the columns of the table under their headers`

### 4. Coverage

Owner: `tests/unit/balance-checks/balance-checks.coverage.test.ts` (new).

40. `an account whose statements cover every day of the year is Covered`
41. `a month without operations inside the period of a statement is covered`
42. `an account with a statement over a part of the year is Partly`
43. `an account without a statement in the year is None`
44. `two statements whose periods meet or overlap cover the days of both`
45. `the coverage is of the account: every currency row of it has the same`
46. `the days checked end on the last day: a current year is checked up to today`
47. `an account that starts in the year is checked from the date of its earliest start balance`
48. `an account without a start balance that starts in the year is checked from the first day of its first statement`
49. `without a period the days checked run from the start of the account, and from its first transaction without a start`
50. `a closed account is checked up to the last day of its last statement`
51. `an account that starts after the last day has no coverage`
52. `a closed account without a statement has no coverage`
53. `a statement of another account does not cover`
54. `an undone import no longer covers`
55. `a changed period of a statement changes the coverage`

### 5. Details of a row

Owner: `tests/unit/balance-checks/balance-checks.details.test.ts` (new).

56. `the stretches are the days checked, oldest first, covered and gaps in turn`
57. `a covered stretch names the imports of its statements, each once`
58. `an account that is Covered has one covered stretch, and one that is None has one gap`
59. `an account without coverage has no stretches`
60. `the written balances of the account and the currency are listed newest first, each with the balance on its date and the difference`
61. `written balances of one date are separate lines with the same On that day; the difference stands on the first and compares their sum`
62. `a written balance of another currency of the account and one after the last day are not listed`
63. `an unknown account fails with Account not found`

### 6. The page Balance Check

The look of the page is the prototype `src/gallery/pages/BalanceCheck.tsx` of the branch
`balance_check_page_prototype`: its table, its details sections, and its dialog become the parts of the page.

Owner: `tests/component/pages/BalancesPage.test.tsx` (its tests of the old page are replaced by these), unless
named.

64. `the table shows a row per account and currency with the columns of the check`
65. `the Account column shows the institution with its kind icon, the account name, and the shown number`
66. `Coverage shows Covered, Partly, or None, and is empty without coverage`
67. `a row without a written balance shows Written, Written on, On that day, and Difference empty`
68. `a Difference other than 0.00 is marked as a warning and a positive one starts with +; 0.00 is not marked`
69. `the page asks for the rows of the period of the selected year, and without a period for all years`
70. `the toolbar has no Add, no Import, and no Bulk Update, and the rows have no selection`
71. `the filters are Institutions, Accounts, Status, Coverage, and With a difference`
72. `the Accounts filter offers the accounts of the chosen institutions, and a change of the institutions drops the accounts outside them`
73. `a column header sorts the rows`
74. `search asks for the rows with the text`
75. `a hidden column leaves the table`
76. `Export saves what export gives`
77. `opened with the filter of an account, the page shows the rows of that account`
78. `a row opens Balance Check Details with the coverage as its badge and the values of the row, and a second click closes it`
79. `the details of a row without a written balance leave out Written, Written on, On that day, and Difference`
80. `Coverage names the year in its heading, and no year with all years`
81. `Coverage shows a bar of the stretches, each telling its dates, its status, and its days`
82. `Coverage tells how many of the days checked are covered, and the number of gaps when there is one`
83. `Coverage lists the stretches oldest first, a covered one with Statements and a gap with Gap, with the year in the dates only with all years`
84. `Statements names the files of the stretch and opens the page Statements on its imports`
85. `a row without coverage says No days to check in this period`
86. `Written Balances lists a card per written balance with its description, date, amount, and On that day`
87. `a card without a difference shows a check mark, and one with a difference shows it on its own line, a positive one with +`
88. `of written balances of one date only the first card shows the difference`
89. `a row without a written balance says No written balances`
90. `Add opens Add Written Balance, which names the account and asks for a date, an amount in the currency of the row, and a description, and writes a balance of that account and currency`
91. `an error of the write is shown under its field, and the dialog stays open`
92. `after Add the row and the details show the new written balance`
93. `Delete asks to confirm with the amount and the date, deletes the balance, and the row and the details follow`
94. `a written balance has no Edit`
95. `the menu has Balance Check in the section Statements, after Reconciliation, and not in the section Accounts` →
    `tests/component/layout/App.test.tsx`
96. `the page has the title Balance Check` → `tests/component/layout/App.test.tsx`
97. `the gallery renders the table and the details of Balance Check in their states` →
    `tests/component/gallery.test.tsx`

The tests that open the page by a link keep their assertions: `CapitalReportPage.test.tsx`, `AccountsPage.test.tsx`,
`DataPage.test.tsx` (the page id `data/balances` and the filter `account_id` stay).

### 7. Speed and the whole app

98. `list of a year answers quickly` → `tests/performance/balance-checks.large.test.ts` (new)
99. `details of a row answers quickly` → `tests/performance/balance-checks.large.test.ts`
100.  `Balance Check shows a row of an imported statement, and a written balance added in the details gives its difference` →
      `tests/e2e/app.spec.ts`

### 8. Removed with what replaced it

- The total of the page Balances: the `summary` of `BalanceService` and
  `tests/unit/balances/balances.summary.test.ts`.
- The configuration of the old page: its `recordPage` setup, its Add, Edit, and Bulk Update forms, its import
  fields, and their tests in `BalancesPage.test.tsx`.
- The view of the balances as a dependency of `AccountBalanceService`.
- The sample page of the prototype in the gallery: its own year select, rows, and state.

`BalanceService` keeps `create`, `delete`, its rules, and the methods Export All and Import All Data use;
`tests/unit/balances/balances.crud.test.ts`, `.export.test.ts`, and `.import.test.ts` stay.

### 9. Documents and the map

`docs/balances.md`, `docs/reports.md`, `docs/accounts.md`, `docs/statements.md`, `docs/user-interface.md`,
`electron/README.md`, `src/README.md`, `docs/architecture/grand-capital.c4`, the seed files when a seed check
(`npm run test:seed`) reads account balances, `CHANGELOG.md` and the version.

## Out of scope

- A report of coverage by month on the page Reports.
- A warning icon on the page Accounts.
- Editing a written balance.
- A balance after worked out by the app and compared with the one of the bank.
- Removing the import and the batch methods of `BalanceService`.
- Converted amounts and a total on the page.
