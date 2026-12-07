# Incomes

## Purpose

Record what was earned, when, in which currency, and in which income category, and see every amount in one chosen
currency, so income in several currencies can be compared and totalled. Marking incomes as passive, such as interest,
cashback, or rent, keeps them apart from the income earned by work. An income works like an [expense](expenses.md)
with a passive flag in place of the mandatory and regular flags; the rules below are the ones that differ.

## Capabilities

- [Single-income CRUD](#single-income-crud) — add, update, delete one income at a time
- [List and browse](#list-and-browse) — sort, filter, search, paginate, in a chosen currency, with a total
- [Batch update](#batch-update) — change date, currency, category, or description on many incomes
- [Batch delete](#batch-delete) — delete many incomes in one call
- [Export](#export) — export selected incomes as a table with chosen columns
- [Import](#import) — load incomes from a table file, row by row

## Global rules

- [ ] An income may be made of a transaction on Reconciliation: it takes its date, currency, and account, which
      stay locked while the transaction is there, and the amount it was made with, which may change. The details show the
      transaction, and the filter Linked to a transaction keeps the incomes with one, or without one; see
      [Transaction Links](transaction-links.md#a-linked-record).
- [ ] An income may have an account, by the rules of the [account of a record](expenses.md#shared-concept-account-of-a-record).
- [ ] An income has a date, an original amount, an original currency, an income category, and passive; description
      is optional.
- [ ] When passive is not given, the income takes the value of its category. Changing a category later does not
      change its existing incomes.
- [ ] Dates, the original amount, the original currency, and the source of an income follow the
      [expense rules](expenses.md#global-rules). An income with an amount below zero is a reversal: income that was
      taken back, as a refund is among expenses.
- [ ] The category must be an existing income category; the built-in income category Unknown is one of them.
- [ ] Incomes count in the year list and in the exchange rate sync like expenses.

## Shared concepts

The selection model and the converted amount are the same as for expenses: see
[selection model](expenses.md#shared-concept-selection-model) and
[converted amount](expenses.md#shared-concept-converted-amount).

---

### Single-income CRUD

**Purpose.** Let the user enter or correct one income.

**Workflow.**

1. User adds an income of 1500 EUR on `2026-03-10` in the "Salary" category.
2. User corrects the amount to 1600.
3. User deletes an income they no longer need.

**Rules.**

- [ ] The category is required: an income without one is rejected with `Category is required`, and so is an income
      whose category does not exist.
- [ ] Update, clearing the description, and the update of the converted amounts follow
      [Single-expense CRUD](expenses.md#single-expense-crud).

---

### List and browse

**Purpose.** Let the user find and review incomes, with every amount shown in one chosen currency.

**Workflow.**

1. User picks a default currency, for example UAH, and browses incomes, newest first.
2. User filters by a date range, by original currency, by income category, and by passive.
3. User searches for "bonus".

**Rules.**

- [ ] Listing, sorting, the date range, original amount, and original currency filters, pagination, and the summary follow
      [List and browse](expenses.md#list-and-browse) of expenses.
- [ ] Every listed income shows its income category name, color, and icon; an income of Unknown has no color or icon.
- [ ] Every listed income shows the taxes expected from it: the tax rate of its category and that share of its
      original amount, in its original currency and to 2 decimals. The rate is the one of the year of the date of the
      income, or else of the last year before it that has one, as
      [Income Categories](income-categories.md#taxes-by-year) describe. An income of 1,600 EUR in a category of 6%
      expects 96.00 EUR. An income of a category without taxes expects none; a rate of 0 expects 0. A reversal
      expects taxes below zero: -1,600 EUR in a category of 6% expects -96.00 EUR.
- [ ] Sorting by category orders incomes by category id, not by the category name.
- [ ] The category filter accepts any number of ids and shows incomes of any selected category; selecting none shows
      all incomes.
- [ ] The passive filter accepts all, yes, or no.
- [ ] Search is a partial, case-insensitive match on the date, the original amount, and the description; the
      category is not searched.

---

### Batch update

**Purpose.** Change the same fields on many incomes in one call.

**Workflow.**

1. User selects incomes, or a filter such as "Salary in 2025".
2. User sets a new category for all of them.
3. The app reports how many incomes were updated.

**Rules.**

- [ ] Selection follows the [shared selection model](expenses.md#shared-concept-selection-model).
- [ ] Before a batch update, the app can ask what the selected incomes share: for every field that can be changed in
      bulk, the value all of them have, or none when they differ or the value is empty.
- [ ] Date, account, original currency, category, passive, and description can be changed; changing the original
      amount on many incomes at once is rejected with `Batch update is not supported for original_amount field`.
- [ ] Sending an empty description clears it on every selected income; leaving description out keeps each one.
- [ ] Changing the date or currency updates the converted amounts.
- [ ] Changing the category keeps the passive of each income.

---

### Batch delete

**Purpose.** Let the user delete many incomes in one call.

**Workflow.**

1. User selects incomes, or a filter.
2. The app deletes them and reports how many were deleted.

**Rules.**

- [ ] Selection follows the [shared selection model](expenses.md#shared-concept-selection-model).

---

### Export

**Purpose.** Let the user export selected incomes as a table with chosen columns, including amounts in the chosen
currency.

**Workflow.**

1. User picks the columns and the incomes, with the same currency as the list.
2. The app returns a header row plus one row per income.

**Rules.**

- [ ] Selection follows the [shared selection model](expenses.md#shared-concept-selection-model); a filter selection
      also carries the list's currency.
- [ ] Columns can be `date`, `institution`, `account_type`, `account`, `last_four`, `original_amount`, `original_currency`, `amount`, `currency`, `category`, `passive`, and
      `description`. An empty column list, a repeated column, or any other column is rejected with a clear error.
- [ ] `category` shows the income category name; `amount` and `currency` show the converted amount and its currency,
      and `amount` is empty when there is no rate or no default currency was chosen.
- [ ] An export with the columns `date`, `original_amount`, `original_currency`, `category`, `passive`, and
      `description` can be imported back as is.

---

### Import

**Purpose.** Let the user bulk-load incomes from a table file without creating duplicates when the same file is
loaded again. Each row is validated on its own so bad rows never block the rest.

**Workflow.**

1. User picks a table file whose header names the columns `date`, `original_amount`, and `original_currency`, and
   optionally `category`, `passive`, and `description`, or says which file column holds each of them (see
   [Import formats](import.md)).
2. The app validates each row. Income categories are found by name, and one that does not exist yet is created; a
   row without a category gets Unknown.
3. Rows already stored are skipped; the rest are added and converted.
4. The app reports how many rows were imported, skipped as duplicates, and failed, how many income categories were
   created, a table of the rows skipped as duplicates, and an error table with each failed row and the reason.

**Rules.**

- [ ] Date and number formats, required columns, ignored columns, and the handling of bad rows follow
      [Import](expenses.md#import) of expenses.
- [ ] A category name matches an existing income category regardless of case, surrounding spaces, or singular and
      plural.
- [ ] A category name that matches no income category creates one with default values, once per name; it is marked as
      imported.
- [ ] Blank or missing passive cells take the value of the row's category.
- [ ] A blank or missing category cell gives the row the Unknown category. A category name that matches Unknown
      (`unknown`) gives Unknown too and creates no category.
- [ ] Two incomes are the same when date, original amount (to 2 decimals), original currency, category, and
      description (ignoring surrounding spaces; blank and missing are the same) match.
- [ ] With some identical incomes already stored and more in the file, only the extra ones are added: importing the
      same file twice adds nothing the second time, while several identical incomes in one file are all kept.
- [ ] An imported income never replaces a stored one, so the updated count is always zero.
