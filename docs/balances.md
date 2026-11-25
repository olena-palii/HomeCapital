# Balances

## Purpose

Record how much money was held, where, and when, in any currency, and see the total of every account in one chosen
currency, for any year or month.

## Capabilities

- [Single-balance CRUD](#single-balance-crud) — add, update, delete one balance at a time
- [List and browse](#list-and-browse) — sort, filter, search, paginate, in a chosen currency, with the total balance
- [Batch update](#batch-update) — change date, account, currency, or description on many balances
- [Batch delete](#batch-delete) — delete many balances in one call
- [Export](#export) — export selected balances as a table with chosen columns
- [Import](#import) — load balances from a table file, row by row

## Global rules

- [ ] A balance has a date, an account, an original amount, and an original currency; the description is optional.
- [ ] The account is one of [Accounts](accounts.md); a balance without one is rejected.
- [ ] A balance of an account with a currency is in that currency; another currency is rejected with
      `UAH Account is selected`, when a balance is added, updated, changed in bulk, or imported. A
      multi-currency account takes any currency.
- [ ] An update that leaves a balance in another currency than its account is also rejected under the account, with
      `UAH Original Currency must be set`.
- [ ] A closed account takes balances like an active one.
- [ ] Dates, the original amount, and the original currency follow the rules of
      [Expenses](expenses.md#global-rules).
- [ ] Every balance records its source: entered or imported, as for expenses.
- [ ] An account that balances point at cannot be deleted, as described in
      [Accounts](accounts.md#single-account-crud).

## Shared concept: selection model

Batch update, batch delete, and export pick the balances they act on as for expenses (see
[Expenses](expenses.md#shared-concept-selection-model)).

## Shared concept: converted amount

Every balance is kept converted into each default currency, by the rate of its date, as for expenses (see
[Expenses](expenses.md#shared-concept-converted-amount)).

## Shared concept: total balance

An account of the total is an account of [Accounts](accounts.md) and an original currency: two accounts of Monobank
in UAH are two accounts, and a multi-currency account with balances in UAH and USD counts once per currency.

- The period ends on the last day of the chosen year or month and starts on January 1 of that year; with no date
  range, the period is the latest year that has balances.
- For every account, the latest date with a balance in the period counts, and all balances of the account on that
  date are summed.
- An account without a balance in the period does not count, so a closed account needs no zero balance.
- The filters and the search choose which balances count; only the date range works as above.
- A balance without a converted amount counts as zero, and its account as unconverted.

Example: 30,000 and 47,000 UAH in one account of Monobank on 2025-12-31 and 4,000 USD in an account of Revolut on
2022-12-31 give 77,000 UAH for 2025, and 4,000 USD for 2022 only.

---

### Single-balance CRUD

**Purpose.** Let the user enter or correct one balance.

**Workflow.**

1. User adds a balance of 1,200 EUR on `2024-03-10` in the Monobank card Black.
2. User corrects the amount to 1,250.
3. User deletes a balance they no longer need.

**Rules.**

- [ ] Update accepts a partial set of fields; fields not included keep their current values.
- [ ] Changing the date, amount, or currency updates the converted amounts.

---

### List and browse

**Purpose.** Let the user find and review balances, with every amount and the total balance shown in one chosen
currency.

**Workflow.**

1. User picks a default currency and a year, and browses balances, newest first.
2. User filters by a month, by institution, account type, and account, and by original currency.
3. User searches for "1234".
4. The app shows the total balance and how many accounts it counts.

**Rules.**

- [ ] Converted amounts, sorting, the date range, the original currency filter, and pagination work as for
      [expenses](expenses.md#list-and-browse).
- [ ] Listing returns balances by date descending, then by the order they were added, newest first, by default;
      sorting by account orders balances by the name of the institution, then the name of the account, then its
      last four digits, ignoring case.
- [ ] Every balance comes with its account as text, the institution of the account with its name and kind, and the
      name, type, last four digits, currency, and status of the account.
- [ ] The institution, account type, and account filters each accept any number of values and show the balances of
      the accounts that match all of them; selecting none shows all balances.
- [ ] The institutions and accounts to filter by are those of every balance, whatever the year or the filters, each
      once.
- [ ] Search is a partial, case-insensitive match on the date, the original amount, the description, and the name
      of the institution, the name, and the last four digits of the account.
- [ ] With a currency chosen, the response includes the [total balance](#shared-concept-total-balance) of the
      filters and the search, the number of accounts it counts, and the number of them unconverted.
- [ ] In a currency that is not default, the total is zero and every matching balance is unconverted. Without a
      currency, there is no total.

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
- [ ] Columns can be `date`, `institution`, `account`, `account_type`, `last_four`, `original_amount`,
      `original_currency`, `amount`, `currency`, and `description`. An empty column list, a repeated column, or any
      other column is rejected with a clear error.
- [ ] `institution` shows the name of the institution of the account, `account` the name of the account,
      `account_type` its type with a capital letter (`Card`), and `last_four` its last four digits.
- [ ] `amount` and `currency` show the converted amount and its currency, and `amount` is empty when there is no
      rate or no default currency was chosen.

---

### Import

**Purpose.** Let the user bulk-load balances from a table file without creating duplicates when the same file is
loaded again.

**Workflow.**

1. User picks a table file whose header names the columns `date`, `account`, `original_amount`, and
   `original_currency`, and optionally `institution`, `account_type`, `last_four`, and `description`, or says which
   file column holds each of them (see [Import formats](import.md)).
2. The app validates each row.
3. Rows already stored are skipped; the rest are added and converted.
4. The app reports how many rows were imported, skipped as duplicates, and failed, with a table of each.

**Rules.**

- [ ] Formats, missing columns, ignored columns, and failed rows work as for [expenses](expenses.md#import).
- [ ] `account` is the name of the account; a row without it fails with `Account is required`.
- [ ] A blank or missing institution cell is Cash. A given institution is found by its name, then by the code of a
      broker, ignoring case; one that matches neither is added as a bank of that name.
- [ ] The account is found by institution, name, and last four digits, ignoring case; the last four digits of an
      account of Cash are not read. The last four digits may be a full card number or IBAN, as for
      [Accounts](accounts.md#import).
- [ ] A row without last four digits names the account of that institution and name without them; when there is
      none, and only one account has that institution and name, it names that account, whatever its digits. With
      several such accounts, it names the only active one.
- [ ] An account that matches none is added as an active multi-currency account of the type of the row, `account`
      when blank; the type is read ignoring case: `Card` is `card`.
- [ ] Institutions and accounts are added once per file, and later rows use them.
- [ ] A row in another currency than the currency of its account fails with the reason of the
      [global rules](#global-rules).
- [ ] Two balances are the same when date, account, original amount (to 2 decimals), original currency, and
      description (ignoring surrounding spaces; blank and missing are the same) match.
- [ ] With some identical balances already stored and more in the file, only the extra ones are added: importing the
      same file twice adds nothing the second time.
- [ ] An imported balance never replaces a stored one, so the updated count is always zero.
