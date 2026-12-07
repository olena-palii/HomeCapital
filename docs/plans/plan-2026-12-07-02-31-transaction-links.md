# Transaction Links, stage 2: storage, services, and pages

Status: Approved (2026-12-07)

## Reference

[Design](../design/design-2026-12-06-23-26-transaction-links.md). Stage 1, the prototype in the gallery, is on this
branch: its components have no tests yet, and part 1 gives them theirs.

## Behaviors to test

Built in this order. Each part ends in a commit on the branch `transaction-links`. One migration for the whole
release, regenerated when a later part changes the schema. The shared rules of a linked record are tested once, on
expenses, unless a table has a rule of its own.

### 1. Components of the prototype

1. `a toast shows its message and its action, and closes by itself and by its button` →
   `tests/component/base/Toast.test.tsx` (new)
2. `tabs aligned to the start keep every tab, with its count and tone` → `tests/component/base/Tabs.test.tsx`
3. `an action menu opens its items and runs the chosen one` → `tests/component/base/ActionMenu.test.tsx` (new)
4. `the status badge names Pending, Approved, and Ignored` →
   `tests/component/data/TransactionStatusBadge.test.tsx` (new)
5. `Linked Records lists every record with its table, label, and amount, and says how much is linked` →
   `tests/component/data/TransactionRecordsSection.test.tsx` (new)
6. `a record opens, and offers Edit and Delete only when they are given` → the same file
7. `the Transaction section shows Bank Description, Counterparty, and the Operation Amount when there is one, and
nothing for a record without a transaction` → `tests/component/data/RecordTransactionSection.test.tsx` (new)

### 2. A record made from a transaction

Owner: `tests/unit/transaction-links/transaction-links.create.test.ts` (new).

8. `an expense made from a transaction takes its date, currency, and account, and the transaction is approved`
9. `defaults give the date, currency, account, and the amount that is left, in the sign of the table`
10. `a second record starts at what the first left: an income of 1000 on +800 leaves a tax of 200`
11. `money in gives an expense a negative amount, a refund`
12. `a transfer takes the outgoing side below zero and the incoming side otherwise`
13. `the date, currency, and account sent are replaced by those of the transaction; the amount sent is kept`
14. `an approved transaction and an ignored one take no record, each with its message`
15. `the issues of the table are answered as its own create answers them`
16. `an External commission takes no transaction`
17. `a dividend takes the broker of the account of the transaction` →
    `tests/unit/transaction-links/transaction-links.tables.test.ts` (new)
18. `a record of each of the six tables is made and listed among the records of its transaction` → the same file

### 3. Status of a transaction

Owner: `tests/unit/transactions/transactions.status.test.ts` (new).

19. `a transaction without records is pending`
20. `records that add up to the amount at two decimals make it approved, and less or more leaves it pending`
21. `an expense, a tax, and a commission add minus their amount; an income and a dividend their amount; a side by
its direction`
22. `list filters by status and answers records, linked_amount, and status_at`
23. `statusCounts counts every status within the filter`
24. `ignore marks pending transactions, skips those with records, and restore ends it`
25. `status_at is the time of the ignore, or of the newest record, and sorts the list`
26. `records of a transaction answer its status, what is linked, the remainder, and each record with its label` →
    `tests/unit/transaction-links/transaction-links.records.test.ts` (new)
27. `of gives the transaction of a record with its status, and nothing for a record without one` → the same file

### 4. Rules of a linked record

Owner: `tests/unit/transaction-links/transaction-links.locked.test.ts` (new).

28. `an update of the date, currency, or account of a linked expense fails on that field, and the amount is updated`
29. `every other value of a linked record is updated`
30. `a batch update skips the locked fields of linked records and answers how many`
31. `a changed amount of a linked record makes its transaction pending, and approved when the records add up again`
32. `a batch update skips the amount of linked records`
33. `a side of a transfer is locked alone: the other side changes`
34. `a linked refund takes the mirrored values of its original and keeps the locked ones of its transaction`
35. `the filter Linked to a transaction keeps the records with one, or without one` →
    `tests/unit/expenses/expenses.list.test.ts`
36. `a transfer with a linked side is linked` → `tests/unit/transfers/transfers.list.test.ts`
37. `merge keeps the transaction of each side, and split gives them back` →
    `tests/unit/transfers/transfers.merge.test.ts`
38. `deleting a linked record makes its transaction pending again` →
    `tests/unit/transaction-links/transaction-links.records.test.ts`
39. `the export of a table includes bank_description of the transaction when asked, and an import ignores it` →
    `tests/unit/expenses/expenses.export.test.ts`

### 5. A transaction changes or goes away

Owner: `tests/unit/transaction-links/transaction-links.follow.test.ts` (new), unless named.

38. `a later import that changes the date of a transaction changes the date of its records`
39. `the only record of an approved transaction takes its new amount`
40. `several records keep their amounts, and the transaction is pending`
41. `the undo of the import that changed a transaction gives its records the values of before`
42. `deleting a transaction deletes its records of every table`
43. `of a transfer with two sides only the linked side goes, and a transfer with that side alone is deleted`
44. `a fee that pointed at a deleted record stays, linked to nothing`
45. `relations count the records of the selected transactions per table` →
    `tests/unit/transactions/transactions.list.test.ts`
46. `the undo of a statement import deletes the records of the transactions it deletes, and undoCounts names
them per table` → `tests/unit/statement-imports/statement-imports.undo.test.ts`
47. `Export All writes ignored in transactions.csv, and Import All reads it and links nothing` →
    `tests/unit/data-transfer/data-transfer.test.ts`
48. `Remove All Data deletes linked records and their transactions` → the same file
49. `the migration adds transaction_id to the six tables and ignored_at to transactions` →
    `tests/unit/db/migrator.test.ts`

### 6. Page Reconciliation

Owner: `tests/component/pages/ReconciliationPage.test.tsx` (new), unless named.

50. `the page opens on Pending, oldest first, with the count of every tab`
51. `Approved and Ignored are sorted by what changed last`
52. `the table has no actions on a row; Ignore is offered for the selection on Pending and Restore on Ignored`
53. `the details show the bank fields with values, New record, and Linked Records, without statements and history`
54. `New record opens the Add dialog of the table with the defaults, with account, date, and currency disabled
under the notice of locked fields`
55. `a record that leaves the transaction pending keeps its details open with the new remainder`
56. `a record that approves the transaction opens the first row left and shows Transaction approved`
57. `Open of the toast shows the tab the transaction went to, with its details`
58. `Ignore and Restore move the transaction, each with its toast`
59. `Edit of a linked record opens its dialog with the three locked fields disabled, and the amount enabled`
60. `Delete of a record of an approved transaction moves it to Pending with its toast`
61. `an Edit of a record that makes an approved transaction pending opens the first row left and says so`
62. `an Edit of a record that makes a pending transaction approved opens the first row left and says so`
63. `the details close when the tab is left empty`
64. `the menu has Reconciliation in the section Statements, after Transactions` →
    `tests/component/layout/App.test.tsx`

### 7. Transactions and the pages of records

63. `Transactions has the column and the filter Status` → `tests/component/pages/TransactionsPage.test.tsx`
64. `the details of a transaction list Linked Records read only, each opening its record on its page` → the same
    file
65. `deleting transactions with records warns with the counts per table` → the same file
66. `deleting a statement import warns with the counts of the records it deletes` →
    `tests/component/pages/StatementsPage.test.tsx`
67. `the details of a linked expense show the section Transaction` → `tests/component/pages/ExpensesPage.test.tsx`
68. `Open transaction shows Reconciliation on the tab of its status, with its details` →
    `tests/component/layout/App.test.tsx`
69. `Edit of a linked expense disables the three locked fields under the notice, and the amount is enabled` →
    `tests/component/pages/ExpensesPage.test.tsx`
70. `Bulk Update reports the linked records whose locked fields it skipped` → the same file
71. `the filter Linked to a transaction is offered` → the same file
72. `each side of a transfer shows its own transaction` → `tests/component/pages/TransfersPage.test.tsx`

### 8. The whole path and the release

73. `a transaction of an imported statement is made an expense on Reconciliation and is approved` →
    `tests/e2e/app.spec.ts`

No tests:

- `electron/ipc/contract.ts` and the preload for `transactionLinks`, covered by the suites of the contract.
- The gallery keeps the entries of the prototype; `tests/component/gallery.test.tsx` mounts them.
- `docs/design/user-interface.md`: Reconciliation, the toast, the notice of locked fields, the sections Linked
  Records and Transaction; `electron/README.md` and `src/README.md` for the new boundaries; the architecture map.
- Feature documentation (`docs/transactions.md`, a new `docs/transaction-links.md`, the pages of the six tables),
  the changelog, and the version.

## Out of scope

- Proposals, Batch Approve, the history of a transaction, the undo of an approval (Release 5); rules (Release 6).
- Investments and Crypto Investments (Release 7).
- Unlink, and linking a record that exists to a transaction.
- Links in Export All and Import All.
