# Balances

## Purpose

Record how much money was held, where, and when, in any currency, and see the total of the latest balance of every
account or wallet in one chosen currency, for any year or month.

## Capabilities

- [Single-balance CRUD](#single-balance-crud) — add, update, delete one balance at a time
- [List and browse](#list-and-browse) — sort, filter, search, paginate, in a chosen currency, with the total balance
- [Batch update](#batch-update) — change date, name, currency, cash, or description on many balances
- [Batch delete](#batch-delete) — delete many balances in one call
- [Export](#export) — export selected balances as a table with chosen columns
- [Import](#import) — load balances from a table file, row by row

## Global rules

- [ ] A balance has a date, a name, an original amount, and an original currency; cash and description are optional.
- [ ] The name is required and up to 100 characters.
- [ ] Cash is yes or no; when it is not given, it is no.
- [ ] Dates, the original amount, and the original currency follow the rules of
      [Expenses](expenses.md#global-rules).
- [ ] Every balance records its source: entered or imported, as for expenses.

## Shared concept: selection model

Batch update, batch delete, and export pick the balances they act on as for expenses (see
[Expenses](expenses.md#shared-concept-selection-model)).

## Shared concept: converted amount

Every balance is kept converted into each default currency, by the rate of its date, as for expenses (see
[Expenses](expenses.md#shared-concept-converted-amount)).

## Shared concept: total balance

A balance is the value of one account or wallet on its date. The total balance of a period is the sum of the latest
balance of every name up to the end of the period, from that period or before it.

- Balances with the same name, compared ignoring case, surrounding spaces, and singular or plural (`Wallet`,
  `wallets` and `WALLET` are one name), are values of one account.
- With a year, the period ends on December 31 of it; with a month, on its last day; with no date range, every
  balance counts with its latest value.
- Of two balances of a name on the same date, the one added last counts.
- The filters and the search choose which balances count; only the date range works differently, as above.
- A latest balance without a converted amount counts as zero and as unconverted.

Example: Bank A 1,000 on 2023-05-10, Bank A 1,200 on 2024-03-10, Bank B 500 on 2023-11-10 give 1,700 for 2024, 1,500
for 2023, 1,700 for March 2024, and 1,500 for February 2024.

---

### Single-balance CRUD

**Purpose.** Let the user enter or correct one balance.

**Workflow.**

1. User adds a balance "Bank A" of 1,200 EUR on `2024-03-10`.
2. User corrects the amount to 1,250.
3. User deletes a balance they no longer need.

**Rules.**

- [ ] Update accepts a partial set of fields; fields not included keep their current values.
- [ ] An empty name is rejected with `Name is required`; a longer one with `Name must be 100 characters or less`.
- [ ] Changing the date, amount, or currency updates the converted amounts.

---

### List and browse

**Purpose.** Let the user find and review balances, with every amount and the total balance shown in one chosen
currency.

**Workflow.**

1. User picks a default currency and a year, and browses balances, newest first.
2. User filters by a month, by name, by cash, and by original currency.
3. User searches for "bank".
4. The app shows the total balance and how many balances it counts.

**Rules.**

- [ ] Converted amounts, sorting, the date range, the original currency filter, and pagination work as for
      [expenses](expenses.md#list-and-browse).
- [ ] Listing returns balances by date descending, then by name A→Z, then by the order they were added, newest
      first, by default.
- [ ] The name filter accepts any number of names and shows balances with any selected name; selecting none shows
      all balances.
- [ ] The names to filter by are those of every balance, whatever the year or the filters, each once, A→Z.
- [ ] The cash filter accepts all, yes, or no.
- [ ] Search is a partial, case-insensitive match on the date, the original amount, the name, and the description.
- [ ] With a currency chosen, the response includes the [total balance](#shared-concept-total-balance) of the
      filters and the search, the number of names it counts, and the number of them unconverted.
- [ ] In a currency that is not default, the total is zero and every matching balance is unconverted. Without a
      currency, there is no total.

---

### Batch update

**Purpose.** Change the same fields on many balances in one call, for example to rename an account.

**Workflow.**

1. User selects balances, or a filter.
2. User sets a new name for all of them.
3. The app reports how many balances were updated.

**Rules.**

- [ ] Selection follows the [shared selection model](#shared-concept-selection-model).
- [ ] Date, name, original currency, cash, and description can be changed; changing the original amount on many
      balances at once is rejected with `Batch update is not supported for original_amount field`.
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
- [ ] Columns can be `date`, `name`, `original_amount`, `original_currency`, `amount`, `currency`, `cash`, and
      `description`. An empty column list, a repeated column, or any other column is rejected with a clear error.
- [ ] `amount` and `currency` show the converted amount and its currency, and `amount` is empty when there is no
      rate or no default currency was chosen; `cash` shows Yes or No.

---

### Import

**Purpose.** Let the user bulk-load balances from a table file without creating duplicates when the same file is
loaded again.

**Workflow.**

1. User picks a table file whose header names the columns `date`, `original_amount`, `original_currency`, and
   `name`, and optionally `cash` and `description`, or says which file column holds each of them (see
   [Import formats](import.md)).
2. The app validates each row.
3. Rows already stored are skipped; the rest are added and converted.
4. The app reports how many rows were imported, skipped as duplicates, and failed, with a table of each.

**Rules.**

- [ ] Formats, missing columns, ignored columns, and failed rows work as for [expenses](expenses.md#import).
- [ ] Cash is read as yes or no, as the flags of expenses; a blank or missing cash cell is no.
- [ ] Two balances are the same when date, name (ignoring case, surrounding spaces, and singular or plural),
      original amount (to 2 decimals), original currency, cash, and description (ignoring surrounding spaces; blank
      and missing are the same) match.
- [ ] With some identical balances already stored and more in the file, only the extra ones are added: importing the
      same file twice adds nothing the second time.
- [ ] An imported balance never replaces a stored one, so the updated count is always zero.
