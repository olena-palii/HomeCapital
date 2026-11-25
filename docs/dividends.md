# Dividends

## Purpose

Record the dividends received, when, from which broker, on which stock, and in which currency, and see every amount in
one chosen currency, so dividends in several currencies can be compared and totalled.

## Capabilities

- [Single-dividend CRUD](#single-dividend-crud) — add, update, delete one dividend at a time
- [List and browse](#list-and-browse) — sort, filter, search, paginate, in a chosen currency, with a total
- [Batch update](#batch-update) — change date, broker, stock, currency, income category, or description on many dividends
- [Batch delete](#batch-delete) — delete many dividends in one call
- [Export](#export) — export selected dividends as a table with chosen columns
- [Import](#import) — load dividends from a table file, row by row

## Global rules

- [ ] A dividend has a date, an original amount, an original currency, a broker, and a stock; the income category
      and the description are optional.
- [ ] A dividend is an income: its category is one of the [income categories](income-categories.md). A dividend
      without one is of the built-in Unknown.
- [ ] Dates, original amounts, original currencies, converted amounts, and the source of a record follow the rules of
      [Expenses](expenses.md#global-rules).
- [ ] The broker is one of the brokers of [Banks & Brokers](institutions.md). A bank or Cash is rejected with
      `Broker must be a broker`.
- [ ] A dividend names its broker by the broker's code, or by its name when the broker has no code: `IBKR`, `XTB`.
- [ ] The stock is one of the stocks of [Stocks](stocks.md), named by its ticker: letters and digits, with `.` or
      `-` inside it (`AAPL`, `BRK.B`, `VOW3.DE`, `RDS-A`), read ignoring case and surrounding spaces. Any other value
      is rejected with `Invalid stock: <value>. Expected format: AAPL`.
- [ ] A ticker no stock has adds the stock, as described in
      [stocks named by records](stocks.md#stocks-named-by-records).
- [ ] Every dividend is kept converted into each default currency, as described in
      [converted amount](expenses.md#shared-concept-converted-amount).

The selection model of batch update, batch delete, and export is the
[selection model of Expenses](expenses.md#shared-concept-selection-model).

---

### Single-dividend CRUD

**Purpose.** Let the user enter or correct one dividend.

**Workflow.**

1. User adds a dividend of 12.50 USD on `2026-03-10` from `IBKR` on `AAPL`.
2. User corrects the amount to 13.
3. User deletes a dividend they no longer need.

**Rules.**

- [ ] Update accepts a partial set of fields; fields not included keep their current values.
- [ ] Sending an empty description in an update clears it.
- [ ] Changing the date, amount, or currency updates the converted amounts.
- [ ] A missing broker or stock is rejected with `<Field> is required`.
- [ ] A dividend added without an income category is of Unknown; an income category that does not exist is rejected.

---

### List and browse

**Purpose.** Let the user find and review dividends, with every amount shown in one chosen currency.

**Workflow.**

1. User picks a default currency, for example EUR, and browses dividends, newest first.
2. User filters by a date range, by original currency, by broker, by stock (each picked from those of their
   dividends), and by income category.
3. User searches for "aapl".

**Rules.**

- [ ] Listing, sorting, the date range and original currency filters, pagination, and the converted amount with its
      summary work as for [expenses](expenses.md#list-and-browse).
- [ ] Listing returns dividends by date descending, then by the order they were added, newest first, by default.
- [ ] Sorting by broker orders dividends by the code of the broker, ignoring case.
- [ ] Every listed dividend shows its income category name and color; a dividend of Unknown has no color. Sorting by
      category orders dividends by category id, as for [Incomes](incomes.md#list-and-browse).
- [ ] Every listed dividend shows the taxes expected from it, by the rule of [Incomes](incomes.md#list-and-browse):
      the tax rate of its income category for the year of its date and that share of its original amount, in its
      original currency and to 2 decimals. A dividend of a category without taxes, such as Unknown, expects none.
- [ ] The income category filter accepts any number of income categories, Unknown among them, and shows dividends
      of any selected one; selecting none shows all dividends.
- [ ] The broker filter accepts any number of brokers and shows dividends of any selected broker; selecting none
      shows all dividends. The brokers to pick from are those of every dividend, whatever the year or the filters.
- [ ] The stock filter accepts any number of stocks and shows dividends of any selected stock; selecting none shows
      all dividends.
- [ ] The stocks to pick from are those of every dividend, whatever the year or the filters, each once, A→Z. With no
      dividends, there are none. The description has no such list.
- [ ] When a broker is picked, the brokers of the dividends come first.
- [ ] Search is a partial, case-insensitive match on the date, the original amount, the stock, and the description.
      The broker, the converted amount, and the currencies are not searched.

---

### Batch update

**Purpose.** Change the same fields on many dividends in one call, for example to correct a broker.

**Workflow.**

1. User selects dividends, or a filter such as "AAPL in 2025".
2. User sets a new broker for all of them.
3. The app reports how many dividends were updated.

**Rules.**

- [ ] Selection follows the [selection model of Expenses](expenses.md#shared-concept-selection-model).
- [ ] Before a batch update, the app can ask what the selected dividends share: for every field that can be changed in
      bulk, the value all of them have, or none when they differ or the value is empty.
- [ ] Date, broker, stock, original currency, income category, and description can be changed; changing the original amount on many
      dividends at once is rejected with `Batch update is not supported for original_amount field`.
- [ ] The broker and the stock follow the [global rules](#global-rules).
- [ ] Sending an empty description clears it on every selected dividend; leaving description out keeps each one.
- [ ] Changing the date or currency updates the converted amounts.

---

### Batch delete

**Purpose.** Let the user delete many dividends in one call.

**Workflow.**

1. User selects dividends, or a filter.
2. The app deletes them and reports how many were deleted.

**Rules.**

- [ ] Selection follows the [selection model of Expenses](expenses.md#shared-concept-selection-model).

---

### Export

**Purpose.** Let the user export selected dividends as a table with chosen columns, including amounts in the chosen
currency.

**Workflow.**

1. User picks the columns and the dividends, with the same currency as the list.
2. The app returns a header row plus one row per dividend.

**Rules.**

- [ ] Selection follows the [selection model of Expenses](expenses.md#shared-concept-selection-model); a filter
      selection also carries the list's currency.
- [ ] Columns can be `date`, `broker`, `stock`, `original_amount`, `original_currency`, `amount`, `currency`,
      `category`, and `description`. An empty column list, a repeated column, or any other column is rejected with a clear error.
- [ ] `broker` is the code of the broker, and `category` the name of the income category.
- [ ] `amount` and `currency` show the converted amount and its currency, and `amount` is empty when there is no rate
      or no default currency was chosen.
- [ ] An export with the columns `date`, `broker`, `stock`, `original_amount`, `original_currency`, `category`, and
      `description` can be imported back as is.

---

### Import

**Purpose.** Let the user bulk-load dividends from a table file, for example a broker statement, without creating
duplicates when the same file is loaded again. Each row is validated on its own so bad rows never block the rest.

**Workflow.**

1. User picks a table file whose header names the columns `date`, `original_amount`, `original_currency`, `broker`,
   and `stock`, and optionally `category` and `description`, or says which file column holds each of them (see
   [Import formats](import.md)).
2. The app validates each row.
3. Rows already stored are skipped; the rest are added and converted.
4. The app reports how many rows were imported, skipped as duplicates, and failed, a table of the rows skipped as
   duplicates, and an error table with each failed row and the reason.

**Rules.**

- [ ] Dates and amounts are read in the file's date and number format, given or recognised (see
      [Import formats](import.md)).
- [ ] A missing required column fails every row with `<Field> is required`.
- [ ] Columns `amount` and `currency` are ignored, as are columns whose header is not recognised.
- [ ] The broker is found by its code or its name, ignoring case: `ibkr` and `interactive brokers` are both IBKR. A
      code wins over a name. A row whose broker matches no institution fails with `Unknown broker: <value>`; a row
      whose broker is a bank fails with `Broker must be a broker`.
- [ ] The stock is read ignoring case: `aapl` is `AAPL`. A row with an invalid stock fails with the reason of the
      [global rules](#global-rules). A ticker no stock has adds the stock, and the result reports how many stocks
      the import added.
- [ ] The income category is found by its name, as for [Incomes](incomes.md#import): a name that matches no income
      category adds one, with a colour of its own; a blank cell, or no `category` column, gives Unknown.
- [ ] Two dividends are the same when date, broker, stock, original amount (to 2 decimals), original currency, and
      description (ignoring surrounding spaces; blank and missing are the same) match. The income category is not
      compared: the same payment with another category is a duplicate.
- [ ] With some identical dividends already stored and more in the file, only the extra ones are added: importing the
      same file twice adds nothing the second time, while several identical dividends in one file are all kept.
- [ ] An imported dividend never replaces a stored one, so the updated count is always zero.
- [ ] A row with a bad, too early, or future date, a bad or negative amount, or an unknown currency is not imported;
      the import continues with the next row. The error table lists all of these problems of the row at once.
