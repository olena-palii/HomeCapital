# Crypto Investments

## Purpose

Record the buys and sales of crypto currencies at a crypto exchange, with their quantity, the amount paid or received,
and currency, and see their amounts in one chosen currency, so the money put into crypto currencies and taken out of
them can be totalled.

## Capabilities

- [Single-crypto-investment CRUD](#single-crypto-investment-crud) — add, update, delete one crypto investment at a
  time
- [List and browse](#list-and-browse) — sort, filter, search, paginate, in a chosen currency, with the buy and sell
  totals
- [Batch update](#batch-update) — change date, exchange, operation, currency, or description on many crypto
  investments
- [Batch delete](#batch-delete) — delete many crypto investments in one call
- [Export](#export) — export selected crypto investments as a table with chosen columns
- [Import](#import) — load crypto investments from a table file, row by row

## Global rules

- [ ] A crypto investment has a date, an exchange, an asset, an operation (`buy` or `sell`), a quantity, an original
      amount, and an original currency; the description is optional.
- [ ] The original amount is the money paid for a buy or received for a sale, without the commission: 0 or greater,
      two decimals, as the amount of an [expense](expenses.md#global-rules). The quantity is greater than 0; otherwise
      it is rejected with `Quantity must be greater than 0`. It has up to 8 decimals; more are rejected with
      `Quantity must have 8 decimals or less`. Any other operation is rejected with
      `Invalid operation: <value>. Expected format: buy | sell`.
- [ ] The price is never stored: every crypto investment is answered with the original amount divided by the
      quantity, rounded to 8 decimals (`100.00` for `0.003` is `33333.33333333`). A price sent with a crypto investment
      is ignored.
- [ ] A crypto investment may be made of a transaction of an account of a crypto exchange on Reconciliation: it takes
      its date, currency, exchange, and operation, which stay locked while the transaction is there, and the amount it
      was made with, which may change. The details show the transaction, and the filter Linked to a transaction keeps
      the crypto investments with one, or without one; see [Transaction Links](transaction-links.md#a-linked-record).
- [ ] The original currency is a currency of the [catalog](currencies.md), never a crypto currency. A swap of one
      crypto currency for another is a sale and a buy, each priced in money.
- [ ] Dates, original currencies, converted amounts, and the source of a record follow the rules of
      [Expenses](expenses.md#global-rules).
- [ ] The exchange is a crypto exchange of [Banks & Brokers](institutions.md); an institution of another kind is
      rejected with `Exchange must be a crypto exchange`. A crypto exchange with crypto investments cannot be deleted
      and must stay a crypto exchange.
- [ ] The asset is a [crypto currency](crypto-currencies.md), named by its code in any case. A code no crypto currency
      has adds the crypto currency, without a name; a crypto investment that fails to save adds none. The code
      follows the rules of a crypto currency: `Invalid asset: <value>. Expected format: USDT`, and
      `<CODE> code is taken by a regular currency`.
- [ ] A crypto currency with crypto investments cannot be deleted and keeps its code.
- [ ] Crypto currencies have no market prices: a crypto investment is worth its amount, and no report counts it.
- [ ] Every crypto investment is kept converted into each default currency, as described in
      [converted amount](expenses.md#shared-concept-converted-amount).
- [ ] A withholding commission or tax may be linked to a crypto investment, as described in [Fees](fees.md).

The selection model of batch update, batch delete, and export is the
[selection model of Expenses](expenses.md#shared-concept-selection-model).

---

### Single-crypto-investment CRUD

**Purpose.** Let the user enter or correct one buy or sale.

**Workflow.**

1. User adds a buy of 1,000 `USDT` for 920.00 EUR on `2026-03-10` at `Binance`; its price is 0.92 EUR.
2. User corrects the amount to 925.00 EUR; the price becomes 0.925 EUR.
3. User deletes a crypto investment they no longer need.

**Rules.**

- [ ] Update accepts a partial set of fields; fields not included keep their current values.
- [ ] Changing the quantity or the amount changes the price; the other one is kept.
- [ ] Changing the date, amount, or currency updates the converted amounts.
- [ ] A missing exchange, asset, quantity, or original amount is rejected with `<Field> is required`.
- [ ] A stored crypto investment is returned with the code of its crypto currency.

---

### List and browse

**Purpose.** Let the user find and review crypto investments, with every amount shown in one chosen currency, and see
how much was bought and sold.

**Workflow.**

1. User picks a default currency, for example EUR, and browses crypto investments, newest first.
2. User filters by a date range, by operation, by exchange, by asset (picked from the assets of their crypto
   investments), and by original currency.
3. User searches for "tether".

**Rules.**

- [ ] Listing, sorting, the date range, original amount, and original currency filters, pagination, and the converted
      amount work as for [expenses](expenses.md#list-and-browse).
- [ ] Each crypto investment shows the name of its exchange and the code of its crypto currency. In a default
      currency it also shows its price in that currency: the converted amount divided by the quantity, empty when the
      amount could not be converted. The price is shown in every currency.
- [ ] Crypto investments can be sorted by price and by price in the default currency.
- [ ] The summary has two totals in the chosen currency: of the matching buys and of the matching sales. Each counts
      its own crypto investments and those of them that could not be converted, which count as zero. In a currency
      that is not default, every matching buy and sale is unconverted.
- [ ] The operation filter shows buys, sales, or both. The exchange filter keeps the crypto investments of the chosen
      exchanges; the asset filter those of the chosen codes, in any case, and offers the codes of the crypto
      investments A to Z.
- [ ] Sorting by exchange orders by its name; sorting by asset orders by the code.
- [ ] Search is a partial, case-insensitive match on the date, the original amount, the code and the name of the crypto
      currency, and the description.

---

### Batch update

**Purpose.** Let the user change the same field on many crypto investments at once.

**Workflow.**

1. User selects crypto investments, or a filter such as "USDT in 2025".
2. User sets a new exchange for all of them.
3. The app reports how many crypto investments were updated.

**Rules.**

- [ ] Selection follows the [selection model of Expenses](expenses.md#shared-concept-selection-model).
- [ ] Date, exchange, operation, original currency, and description can be changed; any other field is rejected with
      `Batch update is not supported for <field> field`.
- [ ] The exchange follows the [global rules](#global-rules).
- [ ] A crypto investment made of a transaction keeps its date, currency, exchange, and operation; the app says how
      many crypto investments kept them.
- [ ] Changing the date or currency updates the converted amounts.

---

### Batch delete

**Purpose.** Let the user delete many crypto investments in one call.

**Workflow.**

1. User selects crypto investments, or a filter.
2. The app deletes them and reports how many were deleted.

**Rules.**

- [ ] Selection follows the [selection model of Expenses](expenses.md#shared-concept-selection-model).
- [ ] The commissions and the taxes linked to a deleted crypto investment stay, linked to nothing.

---

### Export

**Purpose.** Let the user export selected crypto investments as a table with chosen columns, including amounts in the
chosen currency.

**Workflow.**

1. User picks the columns and the crypto investments, with the same currency as the list.
2. The app returns a header row plus one row per crypto investment.

**Rules.**

- [ ] Selection follows the [selection model of Expenses](expenses.md#shared-concept-selection-model); a filter
      selection also carries the list's currency.
- [ ] Columns can be `date`, `exchange`, `asset`, `operation`, `quantity`, `price`, `converted_price`,
      `original_amount`, `original_currency`, `amount`, `currency`, `description`, and `bank_description`, the
      description of the transaction of a crypto investment made of one. An empty column list, a repeated column, or
      any other column is rejected with a clear error.
- [ ] `price` is the original amount divided by the quantity, as the list shows it.
- [ ] `exchange` is the name of the exchange; `asset` is the code of the crypto currency.
- [ ] `amount`, `currency`, and `converted_price` are filled when a default currency was chosen; `amount` and
      `converted_price` are empty when there is no rate.
- [ ] An exported file can be imported back as is.

---

### Import

**Purpose.** Let the user bulk-load crypto investments from a table file without creating duplicates when the same
file is loaded again. Each row is validated on its own so bad rows never block the rest.

**Workflow.**

1. User picks a table file whose header names the columns `date`, `exchange`, `asset`, `operation`, `quantity`,
   `original_amount`, and `original_currency`, and optionally `description`, or says which file column holds each of them (see
   [Import formats](import.md)).
2. The app validates each row.
3. Rows already stored are skipped; the rest are added and converted.
4. The app reports how many rows were imported, skipped as duplicates, and failed, a table of the rows skipped as
   duplicates, and an error table with each failed row and the reason.

**Rules.**

- [ ] Dates and numbers are read in the file's date and number format, given or recognised (see
      [Import formats](import.md)).
- [ ] A missing required column fails every row with `<Field> is required`.
- [ ] A `price` column is ignored: the price is worked out of the amount. The columns `amount`, `currency`,
      `converted_price`, and `bank_description` are ignored, as are columns whose header is not recognised.
- [ ] The exchange is found by its name, ignoring case.
- [ ] A new code adds its crypto currency once, and the result reports the number of crypto currencies added.
- [ ] The operation is `buy` or `sell` in any case.
- [ ] Two crypto investments are the same when date, exchange, asset, operation, quantity (to 8 decimals), original
      amount, original currency, and description (ignoring surrounding spaces; blank and missing are the same)
      match.
- [ ] With some identical crypto investments already stored and more in the file, only the extra ones are added:
      importing the same file twice adds nothing the second time, while several identical crypto investments in one
      file are all kept.
- [ ] An imported crypto investment never replaces a stored one, so the updated count is always zero.
