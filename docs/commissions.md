# Commissions

## Purpose

Record the fees the bank or the broker charged, when, in which currency, and of which kind, and see every amount in
one chosen currency, so fees in several currencies can be compared and totalled.

## Capabilities

- [Single-commission CRUD](#single-commission-crud) — add, update, delete one commission at a time
- [List and browse](#list-and-browse) — sort, filter, search, paginate, in a chosen currency, with a total
- [Batch update](#batch-update) — change date, currency, type, or description on many commissions
- [Batch delete](#batch-delete) — delete many commissions in one call
- [Export](#export) — export selected commissions as a table with chosen columns
- [Import](#import) — load commissions from a table file, row by row

## Global rules

- [ ] A commission has a date, an original amount, and an original currency; type and description are optional.
- [ ] The type is one of `atm`, `investment`, `banking`, and `other`, shown as ATM, Investment, Banking, and Other.
      A commission without a type is stored as `other`.
- [ ] Dates, original amounts, original currencies, the source of a commission, and the converted amounts follow the
      same rules as [Expenses](expenses.md#global-rules). A commission is converted like an expense (see
      [Shared concept: converted amount](expenses.md#shared-concept-converted-amount)).
- [ ] Batch update, batch delete, and export pick commissions by the
      [shared selection model](expenses.md#shared-concept-selection-model).

---

### Single-commission CRUD

**Purpose.** Let the user enter or correct one commission.

**Workflow.**

1. User adds a commission of 2.50 EUR on `2026-03-10` of the type ATM.
2. User corrects the amount to 3.
3. User deletes a commission they no longer need.

**Rules.**

- [ ] Update accepts a partial set of fields; fields not included keep their current values.
- [ ] Sending an empty description in an update clears it.
- [ ] A type that is not one of the four types is rejected with the list of types.
- [ ] Changing the date, amount, or currency updates the converted amounts.

---

### List and browse

**Purpose.** Let the user find and review commissions, with every amount shown in one chosen currency.

**Workflow.**

1. User picks a default currency and browses commissions, newest first.
2. User filters by a date range, by original currency, and by type.
3. User searches for "card".

**Rules.**

- [ ] Listing, sorting, pagination, the converted amount, and the summary work as for
      [Expenses](expenses.md#list-and-browse); the summary is the sum of the converted amounts of all matching
      commissions and the number of unconverted ones.
- [ ] Listing returns commissions by date descending, then by the order they were added, newest first, by default.
- [ ] The type filter accepts any number of types and shows commissions of any selected type; selecting none shows
      all commissions.
- [ ] Search is a partial, case-insensitive match on the date, the original amount, and the description. The type is
      not searched.

---

### Batch update

**Purpose.** Change the same fields on many commissions in one call.

**Workflow.**

1. User selects commissions, or a filter such as "ATM in 2025".
2. User sets a new type for all of them.
3. The app reports how many commissions were updated.

**Rules.**

- [ ] Selection follows the [shared selection model](expenses.md#shared-concept-selection-model).
- [ ] Before a batch update, the app can ask what the selected commissions share: for every field that can be changed in
      bulk, the value all of them have, or none when they differ or the value is empty.
- [ ] Date, original currency, type, and description can be changed; changing the original amount on many
      commissions at once is rejected with `Batch update is not supported for original_amount field`.
- [ ] Sending an empty description clears it on every selected commission; leaving description out keeps each one.
- [ ] Changing the date or currency updates the converted amounts.

---

### Batch delete

**Purpose.** Let the user delete many commissions in one call.

**Workflow.**

1. User selects commissions, or a filter.
2. The app deletes them and reports how many were deleted.

**Rules.**

- [ ] Selection follows the [shared selection model](expenses.md#shared-concept-selection-model).

---

### Export

**Purpose.** Let the user export selected commissions as a table with chosen columns, including amounts in the
chosen currency.

**Workflow.**

1. User picks the columns and the commissions, with the same currency as the list.
2. The app returns a header row plus one row per commission.

**Rules.**

- [ ] Selection follows the [shared selection model](expenses.md#shared-concept-selection-model); a filter selection
      also carries the list's currency.
- [ ] Columns can be `date`, `original_amount`, `original_currency`, `amount`, `currency`, `type`, and
      `description`. An empty column list, a repeated column, or any other column is rejected with a clear error.
- [ ] `type` is written as stored (`atm`, `investment`, `banking`, `other`); `amount` and `currency` show the
      converted amount and its currency, and `amount` is empty when there is no rate or no default currency was
      chosen.
- [ ] An export with the columns `date`, `original_amount`, `original_currency`, `type`, and `description` can be
      imported back as is.

---

### Import

**Purpose.** Let the user bulk-load commissions from a table file without creating duplicates when the same file is
loaded again. Each row is validated on its own so bad rows never block the rest.

**Workflow.**

1. User picks a table file whose header names the columns `date`, `original_amount`, and `original_currency`, and
   optionally `type` and `description`, or says which file column holds each of them (see
   [Import formats](import.md)).
2. The app validates each row.
3. Rows already stored are skipped; the rest are added and converted.
4. The app reports how many rows were imported, skipped as duplicates, and failed, a table of the rows skipped as
   duplicates, and an error table with each failed row and the reason.

**Rules.**

- [ ] Dates and amounts, missing columns, and bad rows follow the rules of the
      [Expenses import](expenses.md#import).
- [ ] A type is read ignoring case and singular or plural: `atm` and `ATMs` are both ATM. A blank or missing type
      cell gives `other`; a type that matches none of the four is a failed row.
- [ ] Two commissions are the same when date, original amount (to 2 decimals), original currency, type, and
      description (ignoring surrounding spaces; blank and missing are the same) match.
- [ ] With some identical commissions already stored and more in the file, only the extra ones are added: importing
      the same file twice adds nothing the second time.
- [ ] An imported commission never replaces a stored one, so the updated count is always zero.
