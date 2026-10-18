# Expenses

## Purpose

Record what was spent, when, in which currency, and on which category, and see every amount in one chosen
currency, so spending in several currencies can be compared and totalled. Bank exports can be loaded as they are.

## Capabilities

- [Single-expense CRUD](#single-expense-crud) — add, update, delete one expense at a time
- [List and browse](#list-and-browse) — sort, filter, search, paginate, in a chosen currency
- [Batch update](#batch-update) — change category, flags, date, currency, or description on many expenses
- [Batch delete](#batch-delete) — delete many expenses in one call
- [Export](#export) — export selected expenses as a table with chosen columns
- [Import](#import) — load expenses from a table file, row by row

## Global rules

- [ ] An expense has a date, an original amount, an original currency, and a category; mandatory, regular, and
      description are optional.
- [ ] Dates are written `YYYY-MM-DD`, must be real calendar days, and cannot be later than today.
- [ ] The original amount must be greater than 0.
- [ ] The original currency must exist in the currency catalog.
- [ ] The category must be an existing category.
- [ ] When mandatory or regular is not given, the expense takes the value of its category. Changing a category later
      does not change its existing expenses.
- [ ] Every expense records its source: entered or imported. Adding or editing an expense by hand marks it as
      entered; an import marks it as imported. The user cannot set the source directly.
- [ ] A category that has expenses cannot be deleted (see [Categories](categories.md)).

## Shared concept: selection model

Batch update, batch delete, and export pick _which_ expenses they act on in the same way. A caller either:

- **Picks specific rows** by passing an explicit list of ids, or
- **Picks everything matching a filter** — the same filter the list uses, minus pagination — optionally excluding a
  few ids.

## Shared concept: converted amount

Every expense is kept converted into each default currency, using the exchange rate of the expense's date (see
[Rates](rates.md)):

- The rate of that date is used, in either direction; an expense dated today uses yesterday's rate.
- Every converted amount is marked with the rate it used: `exact` for the rate of the expense's date, `nearest` for
  the rate of the closest date, `missing` when there is no rate.
- Without a rate on that date, the rate of the closest date is used, the earlier one first, and the amount is marked
  `nearest`.
- Without any rate, the converted amount is empty and marked `missing`.
- Missing rates are fetched online in the background; when they arrive, the converted amounts are updated.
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
3. User filters by a date range, by original currency, by category, and by mandatory or regular.
4. User searches for "latte".

**Rules.**

- [ ] With a default currency chosen, every expense shows its converted amount, its currency, and which rate it
      used (`exact`, `nearest`, or `missing`). Without one, or with a currency that is not default, expenses show only their original amount.
- [ ] Every listed expense shows its category name.
- [ ] Listing returns expenses by date descending, then by the order they were added, newest first, by default.
- [ ] Sort supports any field and the converted amount; expenses without a converted amount come last in either
      direction. Sorting by the converted amount without a default currency uses the default order.
- [ ] The date range filter includes both end dates; either end can be left open.
- [ ] The original currency and category filters each accept any number of values and show expenses with any
      selected value; selecting none shows all expenses.
- [ ] Mandatory and regular filters accept all, yes, or no.
- [ ] Search is a partial, case-insensitive match on the description.
- [ ] Pagination uses `page` (1-based) and `size`; the response includes the total number of matching expenses and
      the total number of pages.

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
- [ ] Date, original currency, category, mandatory, regular, and description can be changed; changing the original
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
- [ ] Columns can be `date`, `original_amount`, `original_currency`, `amount`, `currency`, `category`, `mandatory`,
      `regular`, and `description`. An empty column list, a repeated column, or any other column is rejected with a
      clear error.
- [ ] `category` shows the category name; `amount` and `currency` show the converted amount and its currency, and
      `amount` is empty when there is no rate or no default currency was chosen.
- [ ] An export with the columns `date`, `original_amount`, `original_currency`, `category`, `mandatory`, `regular`,
      and `description` can be imported back as is.

---

### Import

**Purpose.** Let the user bulk-load expenses from a table file, for example a bank export, without creating
duplicates when the same file is loaded again. Each row is validated on its own so bad rows never block the rest.

**Workflow.**

1. User picks a table file whose header names the columns `date`, `original_amount`, `original_currency`, and
   `category`, and optionally `mandatory`, `regular`, and `description`, or says which file column holds each of
   them (see [Import formats](import.md)).
2. The app validates each row. Categories are found by name, and a category that does not exist yet is created.
3. Rows already stored are skipped; the rest are added and converted.
4. The app reports how many rows were imported, skipped as duplicates, and failed, how many categories were created,
   and an error table with each failed row and the reason.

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
- [ ] Blank or missing mandatory and regular cells take the value of the row's category.
- [ ] Two expenses are the same when date, original amount (to 2 decimals), original currency, category, and
      description (ignoring surrounding spaces; blank and missing are the same) match.
- [ ] With some identical expenses already stored and more in the file, only the extra ones are added: importing the
      same file twice adds nothing the second time, while several identical purchases in one file are all kept.
- [ ] An imported expense never replaces a stored one, so the updated count is always zero.
- [ ] A row with a bad or future date, a bad or non-positive amount, or an unknown currency is not imported; the import
      continues with the next row. The error table lists all of these problems of the row at once.
- [ ] Files covering ten years of daily expenses import in one go.
