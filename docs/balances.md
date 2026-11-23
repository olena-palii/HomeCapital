# Balances

## Purpose

Record how much money was held, where, and when, in any currency, and see the total of every account in one chosen
currency, for any year or month.

## Capabilities

- [Single-balance CRUD](#single-balance-crud) — add, update, delete one balance at a time
- [List and browse](#list-and-browse) — sort, filter, search, paginate, in a chosen currency, with the total balance
- [Batch update](#batch-update) — change date, institution, currency, account type, or description on many balances
- [Batch delete](#batch-delete) — delete many balances in one call
- [Export](#export) — export selected balances as a table with chosen columns
- [Import](#import) — load balances from a table file, row by row

## Global rules

- [ ] A balance has a date, an institution, an original amount, and an original currency; account type, last four
      digits, and description are optional.
- [ ] The institution is Cash, a bank, or a broker of [Banks & Brokers](institutions.md); a balance without one is
      in Cash.
- [ ] The account type is `account` or `card`; any other value is rejected with
      `Invalid account_type: <value>. Expected format: account | card`.
- [ ] The last four digits are exactly 4 digits; anything else is rejected with `Last four digits must be 4 digits`.
- [ ] Dates, the original amount, and the original currency follow the rules of
      [Expenses](expenses.md#global-rules).
- [ ] Every balance records its source: entered or imported, as for expenses.
- [ ] An institution that balances point at cannot be deleted, as described in
      [Banks & Brokers](institutions.md#single-institution-crud).

## Shared concept: selection model

Batch update, batch delete, and export pick the balances they act on as for expenses (see
[Expenses](expenses.md#shared-concept-selection-model)).

## Shared concept: converted amount

Every balance is kept converted into each default currency, by the rate of its date, as for expenses (see
[Expenses](expenses.md#shared-concept-converted-amount)).

## Shared concept: total balance

An account is an institution and an original currency: Monobank UAH and Monobank USD are two accounts. The account
type and the last four digits do not make another account.

- The period ends on the last day of the chosen year or month and starts on January 1 of that year; with no date
  range, the period is the latest year that has balances.
- For every account, the latest date with a balance in the period counts, and all balances of the account on that
  date are summed.
- An account without a balance in the period does not count, so a closed account needs no zero balance.
- The filters and the search choose which balances count; only the date range works as above.
- A balance without a converted amount counts as zero, and its account as unconverted.

Example: Monobank UAH 30,000 and 47,000 on 2025-12-31 and Revolut USD 4,000 on 2022-12-31 give Monobank UAH 77,000 for
2025, and Revolut USD 4,000 for 2022 only.

---

### Single-balance CRUD

**Purpose.** Let the user enter or correct one balance.

**Workflow.**

1. User adds a balance of 1,200 EUR at Monobank on `2024-03-10`, a card ending in `1234`.
2. User corrects the amount to 1,250.
3. User deletes a balance they no longer need.

**Rules.**

- [ ] Update accepts a partial set of fields; fields not included keep their current values.
- [ ] Sending an empty account type or last four digits in an update clears it.
- [ ] Changing the date, amount, or currency updates the converted amounts.

---

### List and browse

**Purpose.** Let the user find and review balances, with every amount and the total balance shown in one chosen
currency.

**Workflow.**

1. User picks a default currency and a year, and browses balances, newest first.
2. User filters by a month, by institution, and by original currency.
3. User searches for "1234".
4. The app shows the total balance and how many accounts it counts.

**Rules.**

- [ ] Converted amounts, sorting, the date range, the original currency filter, and pagination work as for
      [expenses](expenses.md#list-and-browse).
- [ ] Listing returns balances by date descending, then by the order they were added, newest first, by default;
      sorting by institution orders balances by the name of the institution, ignoring case.
- [ ] In a default currency, every balance comes with the name and the kind of its institution.
- [ ] The institution filter accepts any number of institutions and shows balances at any of them; selecting none
      shows all balances.
- [ ] The institutions to filter by are those of every balance, whatever the year or the filters, each once.
- [ ] Search is a partial, case-insensitive match on the date, the original amount, the name of the institution,
      the last four digits, and the description.
- [ ] With a currency chosen, the response includes the [total balance](#shared-concept-total-balance) of the
      filters and the search, the number of accounts it counts, and the number of them unconverted.
- [ ] In a currency that is not default, the total is zero and every matching balance is unconverted. Without a
      currency, there is no total.

---

### Batch update

**Purpose.** Change the same fields on many balances in one call, for example to move them to another institution.

**Workflow.**

1. User selects balances, or a filter.
2. User sets a new institution for all of them.
3. The app reports how many balances were updated.

**Rules.**

- [ ] Selection follows the [shared selection model](#shared-concept-selection-model).
- [ ] Date, institution, original currency, account type, and description can be changed; changing the original
      amount on many balances at once is rejected with `Batch update is not supported for original_amount field`.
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
- [ ] Columns can be `date`, `institution`, `original_amount`, `original_currency`, `amount`, `currency`,
      `account_type`, `last_four`, and `description`. An empty column list, a repeated column, or any other column is
      rejected with a clear error.
- [ ] `institution` shows the code of the institution, or its name when it has no code; `account_type` shows the
      type as stored.
- [ ] `amount` and `currency` show the converted amount and its currency, and `amount` is empty when there is no
      rate or no default currency was chosen.

---

### Import

**Purpose.** Let the user bulk-load balances from a table file without creating duplicates when the same file is
loaded again.

**Workflow.**

1. User picks a table file whose header names the columns `date`, `original_amount`, and `original_currency`, and
   optionally `institution`, `account_type`, `last_four`, and `description`, or says which file column holds each of
   them (see [Import formats](import.md)).
2. The app validates each row.
3. Rows already stored are skipped; the rest are added and converted.
4. The app reports how many rows were imported, skipped as duplicates, and failed, with a table of each.

**Rules.**

- [ ] Formats, missing columns, ignored columns, and failed rows work as for [expenses](expenses.md#import).
- [ ] The institution is found by its name or its code, ignoring case; a blank or missing institution cell is Cash.
- [ ] An institution that matches none is added as a bank of that name, once per file, and later rows use it.
- [ ] The account type is read ignoring case: `Card` is `card`.
- [ ] Two balances are the same when date, institution, original amount (to 2 decimals), original currency, account
      type, last four digits, and description (ignoring surrounding spaces; blank and missing are the same) match.
- [ ] With some identical balances already stored and more in the file, only the extra ones are added: importing the
      same file twice adds nothing the second time.
- [ ] An imported balance never replaces a stored one, so the updated count is always zero.
