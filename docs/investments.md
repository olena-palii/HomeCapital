# Investments

## Purpose

Record the buys and sales of stocks at a broker, with their quantity, price, and currency, and see their proceeds in
one chosen currency, so the money put into stocks and taken out of them can be totalled.

## Capabilities

- [Single-investment CRUD](#single-investment-crud) — add, update, delete one investment at a time
- [List and browse](#list-and-browse) — sort, filter, search, paginate, in a chosen currency, with the buy and sell
  totals
- [Batch update](#batch-update) — change date, broker, operation, currency, or description on many investments
- [Batch delete](#batch-delete) — delete many investments in one call
- [Export](#export) — export selected investments as a table with chosen columns
- [Import](#import) — load investments from a table file, row by row
- [Portfolio value and gains](#portfolio-value-and-gains) — what the stocks cost, what they are worth, and what they
  gained, for reports

## Global rules

- [ ] An investment has a date, a broker, a stock, an operation (`buy` or `sell`), a quantity, a price, and an
      original currency; the description is optional.
- [ ] The quantity is greater than 0; otherwise it is rejected with `Quantity must be greater than 0`. The price is 0
      or greater; otherwise it is rejected with `Price must be 0 or greater`. Both have up to 6 decimals; more are
      rejected with `Quantity must have 6 decimals or less` or `Price must have 6 decimals or less`. Any other
      operation is rejected with `Invalid operation: <value>. Expected format: buy | sell`.
- [ ] The original amount of an investment is its proceeds: quantity × price, rounded to cents. The app computes it on
      every save; an original amount sent with an investment is ignored.
- [ ] Dates, original currencies, converted amounts, and the source of a record follow the rules of
      [Expenses](expenses.md#global-rules).
- [ ] The broker and the stock follow the rules of [Dividends](dividends.md#global-rules): the broker is a broker of
      [Banks & Brokers](institutions.md), the stock is named by its ticker, and a ticker no stock has adds the stock
      to [Stocks](stocks.md). An investment that fails to save adds no stock.
- [ ] The asset class belongs to the stock, not to the investment: an investment shows the current asset class of its
      stock and never changes it. It is changed on [Stocks](stocks.md).
- [ ] A stock with investments gets its daily [prices](stock-prices.md) from its earliest investment on: writing
      investments starts their download in the background.
- [ ] A broker with investments cannot be deleted and must stay a broker; a stock with investments cannot be deleted.
- [ ] Every investment is kept converted into each default currency, as described in
      [converted amount](expenses.md#shared-concept-converted-amount).

The selection model of batch update, batch delete, and export is the
[selection model of Expenses](expenses.md#shared-concept-selection-model).

---

### Single-investment CRUD

**Purpose.** Let the user enter or correct one buy or sale.

**Workflow.**

1. User adds a buy of 12 `VT` at 142.62 USD on `2026-03-10` at `IBKR`; its proceeds are 1,711.44 USD.
2. User corrects the quantity to 10; the proceeds become 1,426.20 USD.
3. User deletes an investment they no longer need.

**Rules.**

- [ ] Update accepts a partial set of fields; fields not included keep their current values.
- [ ] Changing the quantity or the price computes the proceeds again from the new and the kept values.
- [ ] Changing the date, quantity, price, or currency updates the converted amounts.
- [ ] A missing broker, stock, quantity, or price is rejected with `<Field> is required`.
- [ ] A stored investment is returned with the ticker of its stock.

---

### List and browse

**Purpose.** Let the user find and review investments, with every amount shown in one chosen currency, and see how
much was bought and sold.

**Workflow.**

1. User picks a default currency, for example EUR, and browses investments, newest first.
2. User filters by a date range, by operation, by broker, by stock (picked from the stocks of their investments), and
   by original currency.
3. User searches for "vt".

**Rules.**

- [ ] Listing, sorting, the date range, original amount, and original currency filters, pagination, and the converted amount work as for
      [expenses](expenses.md#list-and-browse).
- [ ] Each investment shows the code of its broker (its name when it has no code) and the ticker of its stock. In a
      default currency it also shows the current asset class of its stock, or none, and its price in that currency:
      the converted proceeds divided by the quantity, empty when the proceeds could not be converted.
- [ ] The summary has two totals in the chosen currency: of the matching buys and of the matching sales. Each counts
      its own investments and those of them that could not be converted, which count as zero. In a currency that is
      not default, every matching buy and sale is unconverted.
- [ ] The operation filter shows buys, sales, or both. The broker and stock filters, the options they offer, and
      sorting by broker or stock work as for [dividends](dividends.md#list-and-browse).
- [ ] Search is a partial, case-insensitive match on the date, the proceeds, the ticker of the stock, and the
      description.

---

### Batch update

**Purpose.** Let the user change the same field on many investments at once.

**Workflow.**

1. User selects investments, or a filter such as "VT in 2025".
2. User sets a new broker for all of them.
3. The app reports how many investments were updated.

**Rules.**

- [ ] Selection follows the [selection model of Expenses](expenses.md#shared-concept-selection-model).
- [ ] Date, broker, operation, original currency, and description can be changed; any other field is rejected with
      `Batch update is not supported for <field> field`.
- [ ] The broker follows the [global rules](#global-rules).
- [ ] Changing the date or currency updates the converted amounts.

---

### Batch delete

**Purpose.** Let the user delete many investments in one call.

**Workflow.**

1. User selects investments, or a filter.
2. The app deletes them and reports how many were deleted.

**Rules.**

- [ ] Selection follows the [selection model of Expenses](expenses.md#shared-concept-selection-model).

---

### Export

**Purpose.** Let the user export selected investments as a table with chosen columns, including amounts in the chosen
currency.

**Workflow.**

1. User picks the columns and the investments, with the same currency as the list.
2. The app returns a header row plus one row per investment.

**Rules.**

- [ ] Selection follows the [selection model of Expenses](expenses.md#shared-concept-selection-model); a filter
      selection also carries the list's currency.
- [ ] Columns can be `date`, `broker`, `stock`, `operation`, `quantity`, `price`, `converted_price`,
      `original_amount`, `original_currency`, `amount`, `currency`, `asset_class`, and `description`. An empty column
      list, a repeated column, or any other column is rejected with a clear error.
- [ ] `broker` is the code of the broker, or its name when it has no code; `stock` is the ticker; `asset_class` is the
      current asset class of the stock, with a capital first letter (`Equities`).
- [ ] `amount`, `currency`, `converted_price`, and `asset_class` are filled when a default currency was chosen;
      `amount` and `converted_price` are empty when there is no rate.
- [ ] An exported file can be imported back as is.

---

### Import

**Purpose.** Let the user bulk-load investments from a table file without creating duplicates when the same file is
loaded again. Each row is validated on its own so bad rows never block the rest.

**Workflow.**

1. User picks a table file whose header names the columns `date`, `broker`, `stock`, `operation`, `quantity`, `price`,
   and `original_currency`, and optionally `description`, or says which file column holds each of them (see
   [Import formats](import.md)).
2. The app validates each row.
3. Rows already stored are skipped; the rest are added and converted.
4. The app reports how many rows were imported, skipped as duplicates, and failed, a table of the rows skipped as
   duplicates, and an error table with each failed row and the reason.

**Rules.**

- [ ] Dates and numbers are read in the file's date and number format, given or recognised (see
      [Import formats](import.md)).
- [ ] A missing required column fails every row with `<Field> is required`.
- [ ] An `original_amount` column is ignored: the proceeds are always computed. The columns `amount`, `currency`,
      `converted_price`, and `asset_class` are ignored, as are columns whose header is not recognised.
- [ ] The broker and the stock are read as for [dividends](dividends.md#import); a new ticker adds its stock once,
      and the result reports the number of stocks added.
- [ ] The operation is `buy` or `sell` in any case.
- [ ] Two investments are the same when date, broker, stock, operation, quantity and price (each to 6 decimals),
      original currency, and description (ignoring surrounding spaces; blank and missing are the same) match.
- [ ] With some identical investments already stored and more in the file, only the extra ones are added: importing
      the same file twice adds nothing the second time, while several identical investments in one file are all kept.
- [ ] An imported investment never replaces a stored one, so the updated count is always zero.

---

### Portfolio value and gains

**Purpose.** Let every report show the same cost, value, and gains of the stocks held: on a day, over a period, and
over all time, at every broker or at one.

**Workflow.**

1. User bought 10 VT at 100 USD when a dollar was 40 UAH and 10 VT at 200 USD at 42, then sold 5 at 250 USD at 45.
2. In UAH the sale has a cost of 31,000 and a gain of 25,250: 22,500 made by the price and 2,750 by the rate.

**Rules.**

- [ ] **Average cost.** The investments up to the day are taken by date, buys before sales on one day. A buy adds its
      quantity and its converted proceeds to the cost of the stock. A sale takes its share of the cost; its realized
      gain is its converted proceeds less that share, and the average cost of what is left does not change.
- [ ] A stock sold out is closed, and a later buy starts a new average.
- [ ] A sale of more than is held sells what is held; the rest is named as oversold, and its part of the proceeds is
      in no gain.
- [ ] With every broker the buys of all brokers are one average; with one broker only its investments count. The
      cost and the gains of the brokers one by one do not add up to those of every broker; the quantities and the
      values do.
- [ ] Commissions are not part of the cost or of a gain: they are reported with the [fees](fees.md).
- [ ] **Value on a day.** A stock is valued at its latest close on or before the day, in its trading currency,
      converted at the stored rate of that day; the close says its day. Its unrealized gain is its value less its
      cost.
- [ ] A day before the first close of a stock is valued at that first close when it is at most 10 days later (a
      purchase on a weekend or an exchange holiday); a first close further away leaves the day without a close.
- [ ] A stock that cannot be valued is worth 0 and is named with the first reason that applies: unverified (no close,
      and the source does not know the stock), no close, no trading currency, or no rate. A close entered by hand
      values an unverified stock.
- [ ] **Price and rate.** A gain is also worked out in the currency of the stock: the part made by the price is that
      gain at the rate of the sale, or of the day of the value, and the rest is the part made by the rate. Both parts
      are unknown when the buys and the sale of a stock are not in one currency or an amount has no rate; a total has
      unknown parts when one of its gains has.
- [ ] **Period.** A period gives the cost and the value of the day before it and of its last day, its buys, its sales,
      what was added (buys less sales, below 0 when more was sold), the realized gain of its sales, its trades in
      total and by broker, the cost and the value at the end of each month, the last one its last day, and how many
      stocks and brokers have an open position on its last day, each broker on its own.
- [ ] **All time.** All time lists every stock ever held, open and closed, by ticker, with what was invested,
      received, and gained.
- [ ] **Several days.** The cost, the value, and the unrealized gain can be given for several days at once, oldest
      first, each equal to the value of that day.
- [ ] **By broker.** All time can be given for every broker with investments at once, each broker on its own, equal
      to all time of that broker.
- [ ] An investment without a rate into the report currency counts as 0 and is named, as the
      [rate quality](reports.md#shared-concept-rate-quality) of reports says.
- [ ] Closes are adjusted for splits and the quantities of the investments are not: a stock bought before a split is
      valued too low.
