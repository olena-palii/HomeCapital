# Balances

## Purpose

Know how much money every account held on any day, worked out from its transactions, and check it against balances
written down from the bank: whether the transactions add up, and whether the statements cover the whole year.

![Balance Check of the demo](screenshots/balance-check.png)

## Capabilities

- [Balance on a day](#balance-on-a-day): what every account held on a day, for reports and the check
- [Balance Check](#balance-check): every account and currency against its latest written balance
- [Coverage](#coverage): which days the statements of an account cover
- [Details of a row](#details-of-a-row): the coverage and the written balances of one account and currency
- [Single-balance CRUD](#single-balance-crud): add, update, delete one written balance at a time
- [List](#list): written balances, sorted, filtered, and searched
- [Batch update](#batch-update) — change date, account, currency, or description on many balances
- [Batch delete](#batch-delete) — delete many balances in one call
- [Export](#export) — export selected balances as a table with chosen columns

## Global rules

- [ ] A written balance is what the user wrote down that an account held on a date; it never changes what the account
      [held](#balance-on-a-day).
- [ ] A balance has a date, an account, an original amount, and an original currency; the description is optional.
- [ ] The account is one of [Accounts](accounts.md); a balance without one is rejected.
- [ ] A balance of an account with a currency is in that currency; another currency is rejected with
      `UAH Account is selected`, when a balance is added, updated, changed in bulk, or imported. A
      multi-currency account takes any currency.
- [ ] An update that leaves a balance in another currency than its account is also rejected under the account, with
      `UAH Original Currency must be set`.
- [ ] A closed account takes balances like an active one.
- [ ] Dates and the original currency follow the rules of [Expenses](expenses.md#global-rules); the original amount
      is any number, below zero for money owed.
- [ ] Every balance records its source: entered or imported, as for expenses.
- [ ] An account that balances point at cannot be deleted, as described in
      [Accounts](accounts.md#single-account-crud).

## Shared concept: selection model

Batch update, batch delete, and export pick the balances they act on as for expenses (see
[Expenses](expenses.md#shared-concept-selection-model)).

## Shared concept: converted amount

Every balance is kept converted into each default currency, by the rate of its date, as for expenses (see
[Expenses](expenses.md#shared-concept-converted-amount)).

---

### Balance on a day

**Purpose.** Let every report and the check show what every account held on any day, by one rule.

**Workflow.**

1. Black starts with 10,000 UAH on 2026-01-01.
2. Its statements bring -2,400 UAH on 2026-01-01 and +50 UAH on 2026-03-15.
3. On 2026-01-31 Black holds 7,600 UAH, and on 2026-03-31 7,650 UAH.

**Rules.**

- [ ] An account holds, in each currency, its [start balance](accounts.md#start-balances) of that currency plus the
      amounts of its [transactions](transactions.md) of that currency, from the date of the start balance up to and
      including the day.
- [ ] The dates are dates of the bank: the date of a transaction as its file wrote it, and the date of a start balance.
- [ ] A transaction on the date of the start balance counts; one before that date does not.
- [ ] An account without a start balance of a currency starts at 0 in it, and all its transactions of that currency
      count.
- [ ] Before the date of its start balance an account holds 0 in that currency.
- [ ] An ignored transaction counts.
- [ ] A commission is its own transaction and is in the sum; the commission kept on an operation is not added.
- [ ] The balance after of the bank and the written balances are not used.
- [ ] An account and a currency are in the answer of a day when they have a start balance dated on or before the day,
      or a transaction on or before the day.
- [ ] The date of an item is the date of its last transaction on or before the day; the date of its start balance when
      it has none.
- [ ] A closed account counts like an active one.
- [ ] An account of Cash is cash; every other account is a bank: accounts and cards of banks, money accounts of
      brokers, and money accounts of exchanges.
- [ ] An amount is converted at the rate of the day asked; without a rate it counts as 0 and is named, as the
      [rate quality](reports.md#shared-concept-rate-quality) of reports says, once per account and currency.

---

### Balance Check

**Purpose.** Let the user see whether the transactions of every account add up to what the bank shows.

**Workflow.**

1. User opens Balance Check and picks a year.
2. Every account and currency shows its balance and the date of its last transaction.
3. Where a balance was written down, it shows beside what the account held on that date, with the difference.
4. User filters the rows with a difference, and opens one.

**Rules.**

- [ ] The last day of the count is the end of the period of the selected year, or today when the period ends later;
      with all years it is today. Nothing after the last day is read.
- [ ] A row is an account and a currency with a start balance, a transaction, or a written balance up to the last day.
      A closed account is a row by the same rule.
- [ ] Balance is what the account [held](#balance-on-a-day) on the last day.
- [ ] Written is the sum of the written balances of the latest date that has one, up to the last day, and Written on is
      that date.
- [ ] On that day is what the account held on the date of Written on, and Difference is On that day less Written, at
      two decimals.
- [ ] A row without a written balance has Written, Written on, On that day, and Difference empty.
- [ ] The amounts are in the currency of the row: nothing is converted, and there is no total.
- [ ] Rows are sorted by the institution, the account, then the currency, ignoring case. Every column sorts, with
      empty values last. Coverage sorts by its degree: None, Partly, then Covered.
- [ ] The rows can be filtered by institution, account, status of the account, [coverage](#coverage), and a difference
      other than 0.00; selecting none shows all rows.
- [ ] Search is a partial, case-insensitive match on the name of the account, its account number, its IBAN, and the
      name of its institution.
- [ ] Export gives every matching row with the shown columns; the account is written as the institution, the name of
      the account, and its account number, else its IBAN.

---

### Coverage

**Purpose.** Let the user see whether the statements of an account cover the whole period, so a missing file shows.

**Workflow.**

1. An account has statements for January to March and for April 15 to September of 2026.
2. For 2026 the account is `Partly` covered, with a gap in April and one from October.

**Rules.**

- [ ] A statement covers its account over its [period](statements.md), so days without operations inside the period
      are covered, also when the statement has no transactions at all. The coverage is of the account: every currency
      row of it has the same.
- [ ] Only statements of the institution of the account count. A statement of a bank that wrote other sides on an
      account of Cash or of a crypto exchange gives it no coverage, no start, and no last day of a closed account,
      and is not named among its statements. The money it wrote is in the balance.
- [ ] The days checked run from the first day of the period of the selected year to the last day. When the account
      starts later, they run from its start: the earliest of the dates of its start balances and the first day of its
      first statement.
- [ ] With all years the days checked run from the start of the account; an account without a start runs from its
      first transaction.
- [ ] A closed account is checked up to the last day of its last statement.
- [ ] `Covered`: every day checked is in the period of a statement of the account. `Partly`: some of them. `None`:
      none of them.
- [ ] An account with no day to check, because it starts after the last day or is closed without a statement, has no
      coverage.
- [ ] Accounts [warns](accounts.md#coverage-warning) about the gaps too. It leaves out the month that is not over and
      accounts of Cash without statements, so an account that is `Partly` or `None` here may have no warning there.

---

### Details of a row

**Purpose.** Let the user find the gap or the wrong day behind a difference, and write down or remove a balance.

**Workflow.**

1. User opens a row and reads the covered stretches and the gaps of the year.
2. User reads every written balance of the row with what the account held on its date.
3. User adds a written balance: a date, an amount in the currency of the row, and a description.
4. User deletes a written balance they no longer need, after a confirmation.

**Rules.**

- [ ] The stretches are the days checked, oldest first, covered and gaps in turn; a covered stretch names the files of
      its statements.
- [ ] The written balances of the account and the currency up to the last day are listed newest first.
- [ ] Written balances of one date are listed apart, each with the same balance on that day; the difference stands on
      the first of them and compares their sum.
- [ ] An added balance follows the [global rules](#global-rules); an error is shown under its field.
- [ ] A written balance is not edited here: it is deleted and added again.

---

### Single-balance CRUD

**Purpose.** Let the user enter or correct one written balance.

**Workflow.**

1. User adds a balance of 1,200 EUR on `2024-03-10` in the Monobank card Black.
2. User corrects the amount to 1,250.
3. User deletes a balance they no longer need.

**Rules.**

- [ ] Update accepts a partial set of fields; fields not included keep their current values.
- [ ] Changing the date, amount, or currency updates the converted amounts.

---

### List

**Purpose.** Let written balances be read as records, for export and for the related records of an account.

**Workflow.**

1. The app lists balances, newest first, filtered and searched.

**Rules.**

- [ ] Converted amounts, sorting, the date range, the original amount and original currency filters, and pagination
      work as for [expenses](expenses.md#list-and-browse).
- [ ] Listing returns balances by date descending, then by the order they were added, newest first, by default;
      sorting by account orders balances by the name of the institution, then the name of the account, then its
      shown number, ignoring case.
- [ ] Every balance comes with its account as text, the institution of the account with its name and kind, and the
      name, account number, IBAN, currency, and status of the account.
- [ ] The institution and account filters each accept any number of values and show the balances of
      the accounts that match all of them; selecting none shows all balances.
- [ ] Search is a partial, case-insensitive match on the date, the original amount, the description, and the name
      of the institution, the name, and the numbers of the account.

---

### Batch update

**Purpose.** Change the same fields on many balances in one call, for example to move them to another account.

**Workflow.**

1. User selects balances, or a filter.
2. User sets a new account for all of them.
3. The app reports how many balances were updated.

**Rules.**

- [ ] Selection follows the [shared selection model](#shared-concept-selection-model).
- [ ] Before a batch update, the app can ask what the selected balances share: for every field that can be changed in
      bulk, the value all of them have, or none when they differ or the value is empty.
- [ ] Date, account, original currency, and description can be changed; changing the original amount on many
      balances at once is rejected with `Batch update is not supported for original_amount field`.
- [ ] Nothing is changed when one of the balances would not be in the currency of its account.
- [ ] A new account with a currency is set together with that original currency: without the currency the account is
      rejected with `UAH Original Currency must be set`, and with another currency both are rejected, the currency
      with `UAH Account is selected`.
- [ ] Changing the date or currency updates the converted amounts.

---

### Batch delete

**Purpose.** Let the user delete many balances in one call.

**Workflow.**

1. User selects balances, or a filter.
2. The app deletes them and reports how many were deleted.

**Rules.**

- [ ] Selection follows the [shared selection model](#shared-concept-selection-model).

---

### Export

**Purpose.** Let the user export selected balances as a table with chosen columns, including amounts in the chosen
currency.

**Workflow.**

1. User picks the columns and the balances, with the same currency as the list.
2. The app returns a header row plus one row per balance.

**Rules.**

- [ ] Selection follows the [shared selection model](#shared-concept-selection-model); a filter selection also
      carries the list's currency.
- [ ] Columns can be `date`, `institution`, `account`, `account_number`, `original_amount`,
      `original_currency`, `amount`, `currency`, and `description`. An empty column list, a repeated column, or any
      other column is rejected with a clear error.
- [ ] `institution` shows the name of the institution of the account, `account` the name of the account,
      and `account_number` its account number, else its IBAN, whole.
- [ ] `amount` and `currency` show the converted amount and its currency, and `amount` is empty when there is no
      rate or no default currency was chosen.
