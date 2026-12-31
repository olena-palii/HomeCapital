# Statements

## Purpose

Keep a record of every statement file imported into [transactions](transactions.md): which transactions it created,
filled, or changed, and what they held before, so a bad file can be undone, a change by the bank is seen later, and
a transaction has a history.

![The Statements page of the demo](screenshots/statements.png)

## Capabilities

- [Recording an import](#recording-an-import) — what an imported file leaves behind
- [List and browse](#list-and-browse) — one row per imported file, with its accounts, period, and counts
- [Period and accounts of a statement](#period-and-accounts-of-a-statement) — change the period of an account of a file, and add accounts without transactions
- [Delete and undo](#delete-and-undo) — deleting a statement undoes what it wrote
- [History of a transaction](#history-of-a-transaction) — the statements that wrote a transaction, its records, and their approvals
- [Export and all data](#export-and-all-data) — statements in an exported file and in the folder of all data

## Global rules

- [ ] A **statement** is one file imported into transactions; it holds a **period** of each account it has rows of,
      or of the account the user names when the file has no transactions, and of each account
      [added](#period-and-accounts-of-a-statement) to it.
- [ ] What a statement did to a transaction is one **operation**: **created**; **updated**, when it filled values the
      transaction lacked or wrote a new status; or **changed**, when it wrote another value than the stored one.
- [ ] A statement comes only from the import of a file on Transactions or from a sync of a
      [bank connection](bank-connections.md#sync), which counts as a file named `Monobank sync` or `Wise sync`: it cannot be added or
      imported on its own, and only its accounts and their periods can be edited.
- [ ] Transactions stay as the institutions wrote them: only an import and the undo of an import write them.

---

## Shared concept: coverage

The periods of the statements of an account tell which days they cover. [Balance Check](balances.md#coverage) shows
which days of a year are covered and where the gaps are, and opens the statements of a covered stretch. A statement of
another institution covers nothing: it only wrote the [other side](transactions.md#statement-import) of its rows on
the account.

---

### Recording an import

**Purpose.** Remember what each imported file did.

**Workflow.**

1. User imports a statement file on Transactions.
2. The app stores the statement with the file name, the institution, the time of the import, a period for each account
   it has rows of, and what it did to each transaction.

**Rules.**

- [ ] A file with at least one row read is stored as a statement; a file whose rows all fail stores none.
- [ ] A file without transactions, with only a header or with no row a step of the format takes, is stored as a
      statement of one account with no operations. The user gives its Statement From and Statement To, and the account
      when the format names none; without them the import is refused and stores nothing.
- [ ] Each account the file has rows of gets the period of the import, also when an earlier statement covers it and
      also when its rows were all duplicates. An account of Cash or of a crypto exchange a step wrote to gets one too.
- [ ] Each transaction the file created, updated, or changed gets one operation; a duplicate gets none.
- [ ] An operation keeps the number of the file row the transaction was read from, the first row after the header
      being 1: two transactions two steps of a format made of one row have the same number.
- [ ] An updated or changed transaction keeps each value the file wrote, with the value before and after.
- [ ] A transaction has one created operation and one more per later statement that wrote it.
- [ ] The result of an import names the statement it stored.

---

### List and browse

**Purpose.** See every imported file in one place and find what it did.

**Workflow.**

1. User opens Statements → Statements: one row per file, newest first.
2. User filters by the year of the header and by institution, searches by file name, and chooses whether statements
   that wrote nothing are shown.
3. User opens a row: the details show each account of the file with its period and its counts.
4. User opens the transactions a statement created, updated, or changed from Related Records.

**Rules.**

- [ ] A row has the time of the import, the file name, the institution, the account of a file with one account or how
      many accounts a file with several has, the period from the earliest start to the latest end of its accounts, and
      how many transactions it created, updated, and changed.
- [ ] A year keeps the statements whose period has a day in it.
- [ ] A statement that created, updated, and changed nothing is left out of the list until Show Empty Statements is
      Yes. Such a statement still covers its period: a [sync of a bank](bank-connections.md) records one for every
      stretch it read without operations, and a file without transactions or imported again records one. A list opened from Related Records
      or from Balance Check with its imports shows them all.
- [ ] A statement of a [sync of a bank](bank-connections.md) is left out of the list until Show Bank Syncs is Yes,
      whatever it wrote. A list opened from Related Records or from Balance Check with its imports shows them all.
- [ ] Related Records list the transactions of a statement once per operation that has any, with their count, and
      open Transactions filtered by the statement and the operation.
- [ ] The Related Records of an account and of a transaction open Statements with the statements of that account or
      that wrote that transaction, and [Balance Check](balances.md#details-of-a-row) opens it with the imports of a
      covered stretch; such a filter has no control in the filter panel, and Reset or Clear search and filters clears
      it.

---

### Period and accounts of a statement

**Purpose.** Correct the period of an account of a file, such as a statement that covers a whole month, and add the
accounts of the bank that had no transactions in it: a file of several accounts names only those with rows.

**Workflow — success.**

1. User opens Edit period and accounts in the details of a statement.
2. User ticks the accounts of the institution the statement covers too, and sets Statement From and Statement To of
   each account.
3. The app saves the accounts with their periods; the period of the statement and Balance Check follow them.

**Workflow — failure.**

1. A period ends before it starts, or leaves out a transaction the statement created.
2. The app changes nothing and shows the reason by the account in the dialog.

**Rules.**

- [ ] An account the file has rows of cannot be removed, also when its rows were all duplicates: a change without it is
      rejected with `An account the file has rows of cannot be removed`.
- [ ] Every other account of the institution of the statement, a closed one too, can be added, and an added one can be
      removed. An account is added only by the user: the file does not say which accounts it was made for.
- [ ] An added account starts with the period of the statement, from the earliest start to the latest end of its
      accounts, and has no operations.
- [ ] The account of a file without transactions counts as an added one: it can be replaced by another.
- [ ] A statement covers at least one account: a change that leaves none is rejected with
      `A statement covers at least one account`.
- [ ] The accounts of statements stored before accounts could be added all had rows in their file, so none of them can
      be removed.
- [ ] A period that ends before it starts is rejected with `Statement To must not be before Statement From`.
- [ ] The period is in the dates of the file: a period that leaves out the date of a transaction the statement
      created is rejected with `Period must include every transaction the statement created`; a transaction it only
      updated or changed does not hold the period.
- [ ] The period and accounts of a statement of a [sync of a bank](bank-connections.md) cannot be changed: its days
      tell where the next sync starts. Its details have no Edit period and accounts, and a change is rejected with
      `The period and accounts of a bank sync cannot be changed`.

---

### Delete and undo

**Purpose.** Take back a file imported by mistake, or one the bank sent again with errors.

**Workflow.**

1. User selects statements and deletes them.
2. The app asks, naming how many transactions will be deleted, and how many values will go back and how many will
   stay when there are any.
3. On confirm, the app undoes the statements and deletes them with their periods, those of added accounts too.

**Rules.**

- [ ] A transaction a statement created is deleted, also when a later statement filled or changed it.
- [ ] A value a statement wrote goes back to the value before when it still holds the value the statement wrote; a
      value filled by the statement goes back to empty.
- [ ] A value a later statement wrote again stays, and is counted as kept.
- [ ] An amount that goes back is converted again.
- [ ] Several statements are undone from the newest to the oldest, so a value two of them wrote goes back through
      both.
- [ ] The transactions of other statements stay as they are.
- [ ] A delete that cannot be done, such as a currency that would go back to empty while its amount stays, changes
      nothing and shows why.
- [ ] A statement whose accounts are all deleted is deleted with the last of them, with no undo.

---

### History of a transaction

**Purpose.** See how a transaction got its values and its records.

**Workflow.**

1. User opens a transaction on Transactions or on Reconciliation.
2. The details show its history, newest first: each statement with its file name, time, and operation, and each value
   it wrote as `Amount: 10.00 => 11.00`, or as `Bank Category => 5411` when it was empty before; each record of the
   transaction with when it was made, by whom, and by which rules; and its ignore.

**Rules.**

- [ ] The history is worked out from what is stored when the details open; nothing is written for it.
- [ ] Each record the transaction has now, a side of a transfer too, has the entry Created at the time it was made:
      Manual or Automatic as the approval that made it, with the names its rules had (`Rule: Groceries`,
      `Rules: Groceries, SILPO`); a record made by New record is Manual, with no rule.
- [ ] The answer of a [review](classification-rules.md#vacations) is the entry Approved of the same record at the time
      of the answer, while it holds, with its source and the rule as stored (`Rule: Built-in: Vacations`).
- [ ] A record whose last approval has the mark Edited has the entry Edited at the time of its last write. A record
      made by New record has none.
- [ ] An ignored transaction has the entry Ignored at the time it was ignored, Manual or Automatic with its rules;
      Ignore by hand is Manual, with no rule.
- [ ] A record is named by its kind and its present label in every entry: `Expense · Groceries`; the amount as its
      table stores it is added when the transaction has several records: `Expense · Pharmacy · 20.00`. An ignored
      transaction is `Transaction`.
- [ ] Entries of one second stand as Edited, Approved, Created, Ignored, then the statements.
- [ ] An undo, a restore, and a deleted record leave no entry, and the entries of what they removed go.
- [ ] A transaction imported before statements were recorded has no entries of statements.
- [ ] Its Related Records on Transactions count the statements that wrote it.

---

### Export and all data

**Purpose.** Keep a list of the imported files outside the app.

**Rules.**

- [ ] Export CSV of the page and `statements.csv` of Export All Data have the time of the import, the file name, the
      institution, the accounts, the period, and the counts, one row per statement.
- [ ] Remove All Data deletes the statements with the transactions, with no undo.
