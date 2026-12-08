# Account Start Balances: storage, service, dialog, and files

Status: Approved (2026-12-08)

## Reference

[Design](../design/design-2026-12-08-14-15-account-start-balances.md).

## Behaviors to test

Built in this order. One migration for the whole release. Nothing is committed until the owner asks.

### 1. Start balances of an account

Owner: `tests/unit/accounts/accounts.start-balances.test.ts` (new), unless named.

1. `an account created with a start balance lists it, and one created without lists none`
2. `a multi-currency account keeps a start balance per currency, listed by currency`
3. `an update with start balances replaces them, and a currency left out loses its start balance`
4. `an update without start balances keeps the stored ones`
5. `a start balance below zero and one of zero are kept`
6. `a row without a date, an amount, or a currency fails under its own field, and nothing is written`
7. `a date that is not a date and a currency outside the catalog fail under their fields`
8. `a second row of one currency fails with Duplicate currency`
9. `an account with a currency refuses a start balance in another currency`
10. `an update that gives the account a currency checks the start balances sent with it`
11. `an update that gives the account a currency without sending start balances fails when a stored one is in
another currency`
12. `a failed account write keeps the stored start balances`
13. `a batch update of the currency is rejected when one of the accounts has a start balance in another currency`
14. `deleting an account deletes its start balances, and they do not keep it from being deleted`
15. `an account with start balances and no related records moves to another institution`
16. `an account of Cash and a closed account take start balances`

### 2. Files

Owner: `tests/unit/accounts/accounts.start-balances.test.ts`, unless named.

17. `export with a start column writes a row per start balance and one row for an account without them`
18. `export without a start column writes one row per account`
19. `import adds an account with its start balance, and a second row of it adds another currency`
20. `import adds a start balance to a stored account, updates a changed one, and skips one that brings nothing new`
21. `a blank start currency is the currency of the account, and is required on a multi-currency account`
22. `a row with a start date and no start amount, or the other way, fails`
23. `a row whose start balance is in another currency than its account fails with the reason`
24. `an exported file with start balances is imported back as is`
25. `Export All writes the start balances in accounts.csv, Import All reads them, and Remove All Data deletes
them` → `tests/unit/data-transfer/data-transfer.test.ts`
26. `the migration creates the table of start balances` → `tests/unit/db/migrator.test.ts`, if the suite checks
    migrations one by one; otherwise no test

### 3. Page Accounts

Owner: `tests/component/pages/AccountsPage.test.tsx`, unless named.

27. `Add has the block Start Balances with No start balances, and Add Start Balance adds a row`
28. `Add sends the filled rows with the account and leaves out a blank row`
29. `on an account with a currency the row has that currency disabled, and Add Start Balance is disabled after
one row`
30. `Edit shows the stored start balances, and a removed row is not sent`
31. `an issue of a row is shown under its field`
32. `Account Details lists the start balances`
33. `the export offers Start Date, Start Amount, and Start Currency, and the import wizard maps them`

No tests:

- The gallery: the block gets an entry (`gallery.test.tsx` renders it).
- `electron/ipc/contract.ts`: no method changes.
- `docs/accounts.md`, `docs/data-storage.md`, `docs/design/user-interface.md`, `electron/README.md`.
- The changelog and the version.

## Out of scope

- The balance of an account from its transactions, on any page or in any report.
- `AccountBalanceService` and the reports that read it.
- The balance check against Balances and the Statement Coverage report (Release 8).
- A start balance filled from the opening balance of a statement.
- A warning about transactions before the start date.
- Start balances in Bulk Update.
- Start quantities of stocks and coins.
- Tests for moving the data of a database of an earlier version, beyond the migration.
