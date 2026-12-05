# Plan — Transactions

Status: Approved (2026-12-02)

## Reference

[design-2026-12-02-18-42-transactions.md](../design/design-2026-12-02-18-42-transactions.md)

## Behaviors to test

Service behaviors go through real services from `createServices`. What `ImportService`, `ConvertedService`, and
`DataPage` already own (formats, the error and duplicate tables, conversion, pagination, the Columns dropdown,
export file names) is not tested again.

### 1. Statement import

1. `importStatement` with an account stores the rows as transactions on it, with the signed amount, the currency,
   and the `bank_*` values, and `list` returns them with the columns of the account →
   tests/unit/transactions/transactions.import.test.ts
2. an account of another institution, or an id of no account, rejects the import under `account_id`; a closed
   account is taken → tests/unit/transactions/transactions.import.test.ts
3. a row without a currency takes the currency of its account; on a multi-currency account it fails with
   `Currency is required`; a row in another currency than its account fails →
   tests/unit/transactions/transactions.import.test.ts
4. `bank_asset`, `bank_quantity`, and `bank_price` are stored for an institution of any kind →
   tests/unit/transactions/transactions.import.test.ts
5. the time is taken from its own column, or else from a date cell with a time, and stored as `HH:mm:ss`; a date
   without a time stores none → tests/unit/transactions/transactions.import.test.ts
6. `readTime` reads `17:44`, `17:44:31`, `2:05 PM`, a time after a date with a space or `T`, with a fraction of a
   second and a time zone, and nothing from a date alone → tests/unit/core/formats.time.test.ts
7. `bank_counterparty_amount` reads `3762,00 USD` as the amount and `bank_counterparty_currency`;
   `bank_external_commission` keeps `17,67 USD, 4,06 USD` as text; `bank_commission_amount` takes the currency
   of its cell or column, or none; `bank_original_amount` without `bank_original_currency` fails its row →
   tests/unit/transactions/transactions.import.test.ts
8. a row that fails is reported with its reason under the header of the file, and the valid rows of the file are
   stored → tests/unit/transactions/transactions.import.test.ts

### 2. Accounts of a file

9. without `account_id`, each row goes to the account of the institution whose `last_four` equals the last four
   digits of its `account_number`: `**** 1234`, `U***1234`, and `UA12...1234` all match `1234` →
   tests/unit/transactions/transactions.accounts.test.ts
10. a cell with fewer than four digits fails its row with `Account number needs four digits`; a number two accounts
    of the institution share fails its rows with `Several accounts end with 1234` →
    tests/unit/transactions/transactions.accounts.test.ts
11. numbers no account has, with `report`: nothing is stored, every count is 0, and `unknownAccounts` names the
    column and the distinct values in file order → tests/unit/transactions/transactions.accounts.test.ts
12. with `create`: one account `Imported` per number with its last four digits, the type account, active, the
    currency of its rows when they share one and multi-currency otherwise; `accountsCreated` counts them and the
    rows are stored on them → tests/unit/transactions/transactions.accounts.test.ts
13. an import that fails after creating accounts keeps neither the accounts nor the transactions →
    tests/unit/transactions/transactions.accounts.test.ts

### 3. Duplicates and changed operations

14. a row with a `bank_transaction_id` equal in every value to the stored transaction of its account, id, and
    currency is a duplicate → tests/unit/transactions/transactions.duplicates.test.ts
15. two rows with one id in two currencies are two transactions →
    tests/unit/transactions/transactions.duplicates.test.ts
16. the same id with another `bank_status` only: the status is written, `updated` is 1, nothing is imported →
    tests/unit/transactions/transactions.duplicates.test.ts
17. the same id with another amount, date, or description: the transaction takes the new values, `changed` is 1,
    and `changedRows` has the row under the header of the file →
    tests/unit/transactions/transactions.duplicates.test.ts
18. rows without an id are counted: with two stored and three equal rows in the file, one is added; a row that
    differs in the account, date, amount, currency, or description is new →
    tests/unit/transactions/transactions.duplicates.test.ts
19. the time is compared only when both have one: a row with a time is a duplicate of a stored one without, and
    two rows with different times are two transactions → tests/unit/transactions/transactions.duplicates.test.ts
20. a row that differs only in `bank_reference`, `bank_status`, or `bank_direction` and has no id is a duplicate →
    tests/unit/transactions/transactions.duplicates.test.ts

### 4. Statements

21. an import stores a statement of the account with the file name and the earliest and latest dates of its rows →
    tests/unit/statements/statements.record.test.ts
22. a given period wider than the rows is stored as given; a side that leaves a row outside rejects the import
    under `period` and stores nothing → tests/unit/statements/statements.record.test.ts
23. a file with rows of three accounts stores three statements; an account whose rows were all duplicates gets one
    too → tests/unit/statements/statements.record.test.ts
24. no statement is stored when one of that account already covers the whole period; a wider period stores a new
    one → tests/unit/statements/statements.record.test.ts
25. deleting transactions leaves the statements; deleting an account without transactions deletes its statements →
    tests/unit/statements/statements.record.test.ts
26. `statementDates` gives the date format of the file and its earliest and latest dates, uses a given format as
    is, gives `null` for a file without a date that reads, and writes nothing →
    tests/unit/transactions/transactions.dates.test.ts

### 5. List

27. the filters `flow` (by the sign of the amount), `bank_status`, `account_id`, `institution_id`, `account_type`,
    and `original_currency` limit the transactions → tests/unit/transactions/transactions.list.test.ts
28. the default order is newest first by date and time, a transaction without a time after those of its day with
    one → tests/unit/transactions/transactions.list.test.ts
29. search finds a transaction by its `bank_transaction_id`, its `bank_counterparty_account`, and the name of its
    account → tests/unit/transactions/transactions.list.test.ts
30. the summary gives money in, money out, and net in the chosen default currency →
    tests/unit/transactions/transactions.list.test.ts
31. `options('bank_status')` gives the statuses of the stored transactions, each once →
    tests/unit/transactions/transactions.list.test.ts
32. the service takes no `create`, `update`, or `batchUpdate` from the renderer: they are not in `methods` →
    tests/unit/ipc/handlers.test.ts

### 6. Other services

33. an account with transactions lists them in `relations` with their currencies, is not deleted, does not move
    to another institution, and takes no currency while they are in another one →
    tests/unit/accounts/accounts.references.test.ts
34. a year that only transactions have is in the year list → tests/unit/years/years.list.test.ts
35. the export of all data writes `statements.csv` and `transactions.csv`, and the import of that folder into an
    empty database gives the same transactions on the same accounts and the same statements, with no new statement
    made by the import of transactions → tests/unit/data-transfer/data-transfer.test.ts
36. importing the exported `transactions.csv` twice adds nothing the second time →
    tests/unit/data-transfer/data-transfer.test.ts
37. an import of 50 000 rows into a table of 200 000 transactions stays within the time the performance suite
    allows → tests/performance/transactions.large.test.ts

### 7. Import wizard

38. an outcome with a question returns the wizard to Confirm with its title, its lines, and its two buttons; the
    confirming button runs the import again with the answer, the other closes the question and stores nothing →
    tests/component/data/ImportWizard.test.tsx
39. the extra fields of Confirm are shown filled with the values the page gives, and their values go to
    `onImport` → tests/component/data/ImportWizard.test.tsx
40. the result shows an extra count only when it is above 0, and an extra download saves its rows →
    tests/component/data/ImportWizard.test.tsx
41. the gallery mounts the wizard with a question, with extra Confirm fields, and with extra result lines →
    tests/component/gallery.test.tsx

### 8. Page

42. the menu has the section Statements above Expenses with Transactions, which opens the page, and the app opens
    on it → tests/component/layout/App.test.tsx
43. the page has no Add button, no edit column, and no Bulk Update, and offers Import CSV, Export CSV, and Delete
    of the selected → tests/component/pages/TransactionsPage.test.tsx
44. the table shows Date, Account, Amount, Currency, and Description, Amount and Currency as the amounts toggle
    says; the other fields appear when ticked in Columns, in the order of the table →
    tests/component/pages/TransactionsPage.test.tsx
45. the Flow, Original Amount, and Status filters send `flow`, `amount_range`, and `bank_status`, and Status
    offers what `options('bank_status')` gives → tests/component/pages/TransactionsPage.test.tsx
46. the total shows Money In and Money Out of the summary → tests/component/pages/TransactionsPage.test.tsx
47. the details panel lists only the fields that have a value →
    tests/component/pages/TransactionsPage.test.tsx
48. the import has the modes Bank, Broker, and Crypto with the sections Account, Main, and Other; it asks for an
    institution of the mode, then offers Account with every account of that institution, or Account
    Number from a column, and does not go on without one of them →
    tests/component/pages/TransactionsPage.test.tsx
49. the period of Confirm is filled from `statementDates`, and the import sends the institution, the account, the
    file name, and the period → tests/component/pages/TransactionsPage.test.tsx
50. unknown account numbers show the column, the first 5 values, `...` with the count of the rest, and Create
    accounts, which imports again with `create`; the result then shows Accounts created →
    tests/component/pages/TransactionsPage.test.tsx
51. in the built app a small statement is imported through the wizard and its transactions are listed on the
    page → tests/e2e/app.spec.ts

## Docs

- `docs/transactions.md` (new) by the `document-feature` skill; `docs/accounts.md`, `docs/import.md` (the time of a
  date), `docs/design/user-interface.md` (3.3, 4.5, 5.19), `electron/README.md`, `src/README.md`, `CHANGELOG.md`.

## Out of scope

- Links of a transaction to records, statuses, and the Reconciliation page (Release 3).
- Saved formats, several imports of one file in one go, account identifiers beyond `last_four`, sample statement
  files (Release 2).
- A list of statements with Edit period and Delete, coverage, and balances from transactions (Release 8).
- A link from a transaction to its statement, and the row of the file kept with a transaction.
- Money out and money in joined from two columns: such a file is imported twice.
- Add, Edit, and Bulk Update of transactions.
