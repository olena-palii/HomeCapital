# Expenses

## Purpose

Record what was spent, when, in which currency, and on which category, and see every amount in one chosen
currency, so spending in several currencies can be compared and totalled. Bank exports can be loaded as they are.

## Capabilities

- [Single-expense CRUD](#single-expense-crud) — add, update, delete one expense at a time
- [List and browse](#list-and-browse) — sort, filter, search, paginate, in a chosen currency, with a total
- [Batch update](#batch-update) — change category, flags, date, currency, or description on many expenses
- [Batch delete](#batch-delete) — delete many expenses in one call
- [Export](#export) — export selected expenses as a table with chosen columns
- [Import](#import) — load expenses from a table file, row by row

## Global rules

- [ ] An expense may be made of a transaction on Reconciliation: it takes its date, currency, and account, which
      stay locked while the transaction is there, and the amount it was made with, which may change. The details show the
      transaction, and the filter Linked to a transaction keeps the expenses with one, or without one; see
      [Transaction Links](transaction-links.md#a-linked-record).
- [ ] An expense has a date, an original amount, an original currency, and a category; mandatory, regular,
      subscription, and description are optional.
- [ ] Dates are written `YYYY-MM-DD`, must be real calendar days, and cannot be earlier than 1999-01-01, the first
      day of the exchange rate history, or later than today.
- [ ] The original amount is any number. An expense with an amount below zero is a refund: money that came back.
      Its converted amount is below zero too, so a total is what was spent less what came back: expenses of 200 EUR
      and a refund of -50 EUR total 150 EUR. An expense of `0` is not a refund. Nothing else marks a refund: a file
      has it as an amount with a minus. A refund may be linked to the expense it gives back, and is then classified
      as that expense is; see [Refunds](refunds.md).
- [ ] The list filters the refunds, or the others.
- [ ] The original currency must exist in the currency catalog.
- [ ] The category must be an existing category; the built-in category Unknown is one of them (see
      [Categories](categories.md#unknown-category)).
- [ ] When mandatory or regular is not given, the expense takes the value of its category. Changing a category later
      does not change its existing expenses.
- [ ] When subscription is not given, the expense is not a subscription.
- [ ] Every expense records its source: entered or imported. Adding or editing an expense by hand marks it as
      entered; an import marks it as imported. The user cannot set the source directly.
- [ ] A category that has expenses cannot be deleted (see [Categories](categories.md)).
- [ ] An expense may have an account; see [account of a record](#shared-concept-account-of-a-record).

## Shared concept: selection model

Batch update, batch delete, and export pick _which_ expenses they act on in the same way. A caller either:

- **Picks specific rows** by passing an explicit list of ids, or
- **Picks everything matching a filter** — the same filter the list uses, minus pagination — optionally excluding a
  few ids.

## Shared concept: account of a record

An expense, an income, a tax, a commission, and a dividend may say which account the money left or reached. The
account is one of [Accounts](accounts.md) and is optional: a record without one has the account Unknown.

- [ ] A closed account is taken as an active one.
- [ ] A record on an account with a currency is in that currency; another currency is rejected with
      `UAH Account is selected`, and an update that leaves it so also under the account, with
      `UAH Original Currency must be set`. A multi-currency account takes any currency.
- [ ] Sending an empty account in an update clears it.
- [ ] A batch update sets an account, or clears it. It never changes a currency the update does not name: a record
      the update would leave in another currency than its account is skipped whole, the others are changed, and the
      app reports how many were skipped. An account with a currency set on 250 UAH, 85 UAH, and 20 EUR changes two
      records and skips one. The same holds for a currency set on records whose accounts have another one.
- [ ] Every listed record with an account comes with the account as text, its institution with its name and kind,
      and the name, type, last four digits, currency, and status of the account.
- [ ] The account filter accepts any number of accounts and Unknown; the account type and institution filters limit
      the records to the accounts that match them. The accounts to filter by are those of every record of the table.
- [ ] Sorting by account orders records by the name of the institution, then the name of the account, then its last
      four digits; the records of Unknown come first.
- [ ] Search also matches the name of the institution, the name, and the last four digits of the account.
- [ ] An export names the account by the columns `institution`, `account_type`, `account`, and `last_four`, written
      as [Balances](balances.md#export) writes them and empty for Unknown.
- [ ] An import row that gives none of the four parts is imported with the account Unknown. A row that gives any of
      them names a stored account as described in [Finding an account](accounts.md#finding-an-account); a row whose
      account is not found, or that matches several, fails with that reason. An import adds no accounts.
- [ ] An import row that names an account is the same as a stored record only on that account; a row that names
      none is the same as a stored record on any account.
- [ ] An account that records point at cannot be deleted (see [Accounts](accounts.md#related-records)).

## Shared concept: converted amount

Every expense is kept converted into each default currency, using the exchange rate of the expense's date (see
[Rates](rates.md)):

- The rate of that date is used, in either direction; an expense dated today uses yesterday's rate.
- Every converted amount is marked with the rate it used: `exact` for the rate of the expense's date, `nearest` for
  the rate of the closest date, `cross` for a rate through another default currency, `missing` when there is no rate.
- Without a rate on that date, the rate of the closest date is used, the earlier one first, and the amount is marked
  `nearest`.
- When the pair has no rate on any date, the amount is converted through another default currency, in default order:
  the first one with a rate (of that date or the closest one) to both currencies is used, for example UAH to USD to
  CZK, and the amount is marked `cross`. A `cross` amount counts in totals and reports like any converted amount.
- Without any rate, the converted amount is empty and marked `missing`.
- Missing rates, and the direct rates of `nearest` and `cross` amounts, are fetched online in the background; when
  they arrive, the converted amounts are updated.
- Adding, removing, or moving a default currency updates the `cross` and `missing` amounts.
- Adding, changing, or deleting a rate, by hand, by import, or by a fetch, updates the converted amounts that use it.
- When a currency becomes default, every expense gets a converted amount in it. Converted amounts in a currency that
  stops being default are kept and stay up to date, so they are ready if it becomes default again.

---

### Single-expense CRUD

**Purpose.** Let the user enter or correct one expense.

**Workflow.**

1. User adds an expense of 80 EUR on `2026-03-10` in the "Food" category.
2. User corrects the amount to 85.
3. User deletes an expense they no longer need.

**Rules.**

- [ ] Update accepts a partial set of fields; fields not included keep their current values.
- [ ] Sending an empty description in an update clears it.
- [ ] Changing the date, amount, or currency updates the converted amounts.

---

### List and browse

**Purpose.** Let the user find and review expenses, with every amount shown in one chosen currency.

**Workflow.**

1. User picks a default currency, for example UAH, and browses expenses, newest first.
2. User sorts by the converted amount to find the largest expenses.
3. User filters by a date range, by original amount, by original currency (picked from the currencies their expenses
   use), by category, and by mandatory, regular, or subscription.
4. User searches for "latte".

**Rules.**

- [ ] With a default currency chosen, every expense shows its converted amount, its currency, and which rate it
      used (`exact`, `nearest`, or `missing`). Without one, or with a currency that is not default, expenses show only their original amount.
- [ ] Every listed expense shows its category name, color, and icon; an expense of Unknown has no color or icon.
- [ ] Listing returns expenses by date descending, then by the order they were added, newest first, by default.
- [ ] Sort supports any field and the converted amount; expenses without a converted amount come last in either
      direction. Sorting by the converted amount without a default currency uses the default order.
- [ ] The description sorts in alphanumeric order ignoring case: numbers first, then Latin, then Cyrillic
      letters, Ukrainian ones in the order of the Ukrainian alphabet. Numbers inside the text sort by value
      (`9 кг` before `10 кг`).
- [ ] Sorting by category orders expenses by category id, not by the category name.
- [ ] Sorting by a column the list does not have is an error that names the column and lists the sortable
      columns.
- [ ] The date range filter includes both end dates; either end can be left open.
- [ ] The original amount filter keeps expenses whose original amount, without its minus, is between the two bounds,
      both included; either bound can be left open. A refund of `-30` matches `20` to `40`. The bounds are compared
      with the amount in its own currency, whatever the chosen currency. A lower bound above the upper one matches
      no expense.
- [ ] The original currency and category filters each accept any number of values and show expenses with any
      selected value; selecting none shows all expenses.
- [ ] Mandatory, regular, and subscription filters accept all, yes, or no.
- [ ] The original currencies to filter by are those of every expense, whatever the year or the filters, each once:
      default currencies first, in their default order, then the others A→Z. With no expenses, there are none.
- [ ] Search is a partial, case-insensitive match, Cyrillic included, on the date, the original amount, and the
      description. The original amount matches as stored, for example `1234.5` or `100.0`; `120` finds an expense of
      `120` and a refund of `-120`. The converted amount and the
      currencies are not searched.
- [ ] Pagination uses `page` (1-based) and `size`; the response includes the total number of matching expenses and
      the total number of pages.
- [ ] With a currency chosen, the response includes a summary of all matching expenses, whatever the page and the
      sort: the sum of their converted amounts in that currency, and the number of unconverted expenses (no rate).
      Expenses converted with a `nearest` rate count in the sum; unconverted ones count as zero.
- [ ] In a currency that is not default, the sum is zero and every matching expense is unconverted. Without a
      currency, there is no summary.

---

### Batch update

**Purpose.** Change the same fields on many expenses in one call, for example to move expenses to another category
before deleting it.

**Workflow.**

1. User selects expenses, or a filter such as "Food in 2025".
2. User sets a new category for all of them.
3. The app reports how many expenses were updated.

**Rules.**

- [ ] Selection follows the [shared selection model](#shared-concept-selection-model).
- [ ] Before a batch update, the app can ask what the selected expenses share: for every field that can be changed in
      bulk, the value all of them have, or none when they differ or the value is empty.
- [ ] Date, account, original currency, category, mandatory, regular, subscription, and description can be changed; changing the original
      amount on many expenses at once is rejected with `Batch update is not supported for original_amount field`.
- [ ] Sending an empty description clears it on every selected expense; leaving description out keeps each one.
- [ ] Changing the date or currency updates the converted amounts.

---

### Batch delete

**Purpose.** Let the user delete many expenses in one call.

**Workflow.**

1. User selects expenses, or a filter.
2. The app deletes them and reports how many were deleted.

**Rules.**

- [ ] Selection follows the [shared selection model](#shared-concept-selection-model).

---

### Export

**Purpose.** Let the user export selected expenses as a table with chosen columns, including amounts in the chosen
currency.

**Workflow.**

1. User picks the columns and the expenses, with the same currency as the list.
2. The app returns a header row plus one row per expense.

**Rules.**

- [ ] Selection follows the [shared selection model](#shared-concept-selection-model); a filter selection also
      carries the list's currency.
- [ ] Columns can be `date`, `institution`, `account_type`, `account`, `last_four`, `original_amount`,
      `original_currency`, `amount`, `currency`, `category`, `mandatory`,
      `regular`, `subscription`, and `description`. An empty column list, a repeated column, or any other column is rejected with a
      clear error.
- [ ] `category` shows the category name; `amount` and `currency` show the converted amount and its currency, and
      `amount` is empty when there is no rate or no default currency was chosen.
- [ ] An export with the columns `date`, `original_amount`, `original_currency`, `category`, `mandatory`, `regular`,
      `subscription`, and `description` can be imported back as is.

---

### Import

**Purpose.** Let the user bulk-load expenses from a table file, for example a bank export, without creating
duplicates when the same file is loaded again. Each row is validated on its own so bad rows never block the rest.

**Workflow.**

1. User picks a table file whose header names the columns `date`, `original_amount`, and `original_currency`, and
   optionally `category`, `mandatory`, `regular`, `subscription`, and `description`, or says which file column holds each of them
   (see [Import formats](import.md)).
2. The app validates each row. Categories are found by name, and a category that does not exist yet is created; a
   row without a category gets Unknown.
3. Rows already stored are skipped; the rest are added and converted.
4. The app reports how many rows were imported, skipped as duplicates, and failed, how many categories were created,
   a table of the rows skipped as duplicates, and an error table with each failed row and the reason.

**Rules.**

- [ ] Dates and amounts are read in the file's date and number format, given or recognised (see
      [Import formats](import.md)).
- [ ] A missing required column fails every row with `<Field> is required`.
- [ ] Columns `amount` and `currency` are ignored, as are columns whose header is not recognised.
- [ ] A category name matches an existing category regardless of case, surrounding spaces, or singular and plural
      (`coffee`, `Coffees` and `Coffee` are one category).
- [ ] A category name that matches no category creates one with default values, once per name; it is marked as
      imported. A row that fails validation creates no category. A row whose new category is not a valid category
      (for example, a name over 100 characters) fails with the reason from Categories.
- [ ] A blank or missing category cell gives the row the Unknown category. A category name that matches Unknown
      (`unknown`) gives Unknown too and creates no category.
- [ ] Blank or missing mandatory and regular cells take the value of the row's category.
- [ ] A blank or missing subscription cell makes the row not a subscription.
- [ ] Two expenses are the same when date, original amount (to 2 decimals), original currency, category, and
      description (ignoring surrounding spaces; blank and missing are the same) match.
- [ ] With some identical expenses already stored and more in the file, only the extra ones are added: importing the
      same file twice adds nothing the second time, while several identical purchases in one file are all kept.
- [ ] An imported expense never replaces a stored one, so the updated count is always zero.
- [ ] A row with a bad, too early, or future date, a bad amount, or an unknown currency is not imported; the import
      continues with the next row. The error table lists all of these problems of the row at once.
- [ ] Files covering ten years of daily expenses import in one go.
