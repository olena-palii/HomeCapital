# Crypto Currencies

## Purpose

Keep the list of the crypto currencies the user holds or held, so [crypto investments](crypto-investments.md) can
name what they bought and sold, and show how much of each is held. A crypto currency has no rate and no price.

## Capabilities

- [Single-currency CRUD](#single-currency-crud) — add, update, delete one at a time
- [List and browse](#list-and-browse) — sort, search, paginate
- [Batch delete](#batch-delete) — delete many crypto currencies in one call
- [Export](#export) — export selected crypto currencies as a table with chosen columns
- [Import](#import) — load crypto currencies from a table file, row by row
- [Quantity](#quantity) — what is held of a crypto currency
- [Related records](#related-records) — the crypto investments that have a crypto currency

## Global rules

- [ ] A crypto currency has a code; the name is optional.
- [ ] The code is required, 2 to 10 letters and digits, stored in upper case without surrounding spaces: `usdt` is
      stored as `USDT`. Any other value is rejected with `Invalid code: <value>. Expected format: USDT`.
- [ ] The code is unique among the crypto currencies ignoring case; the page shows a clash as "Duplicate entry".
- [ ] The code is not the code of a currency of the [catalog](currencies.md): `GEL` is rejected with
      `GEL code is taken by a regular currency`.
- [ ] The name is up to 100 characters; a blank name is none. Two crypto currencies can have the same name.
- [ ] A crypto investment that names a code no crypto currency has adds the crypto currency, without a name.
- [ ] Every crypto currency has a [quantity](#quantity): what is held of it. It is worked out, never entered.
- [ ] A crypto currency that crypto investments have cannot be deleted; the reason is
      `Crypto currencies with crypto investments cannot be deleted.`
- [ ] A new installation has BTC (Bitcoin), ETH (Ethereum), USDT (Tether), and USDC (USD Coin). They can be changed
      or deleted like any other crypto currency.
- [ ] Crypto currencies have no bulk update, no defaults, and no order of their own.
- [ ] Crypto currencies do not depend on the year; only their [quantity](#quantity) does.

## Shared concept: selection model

Batch delete and export pick their crypto currencies as described in the
[selection model of Categories](categories.md#shared-concept-selection-model).

---

### Single-currency CRUD

**Purpose.** Let the user add, update, and delete one crypto currency at a time.

**Workflow.**

1. User adds `SOL` with the name Solana.
2. User corrects the name, or the code.
3. User deletes a crypto currency added by mistake.

**Rules.**

- [ ] Update accepts a partial set of fields; fields not included keep their current values.
- [ ] The rules of the code and the name hold for an update as for a new crypto currency.
- [ ] The code of a crypto currency that crypto investments have does not change: the reason names it,
      `USDT has crypto investments`. Its name does.
- [ ] A crypto currency that crypto investments have is kept when deleted, with the reason above.

---

### List and browse

**Purpose.** Let the user find a crypto currency.

**Rules.**

- [ ] The list is ordered by code A to Z by default.
- [ ] It sorts by code, name, and quantity; equal values keep the default order. With a year it sorts by the
      quantity of that year.
- [ ] Search looks in the code and the name, ignoring case.

---

### Batch delete

**Purpose.** Delete many crypto currencies in one call.

**Rules.**

- [ ] Deletes every selected crypto currency that no crypto investment has, and answers how many were deleted.
- [ ] Each crypto currency that crypto investments have is kept and reported with the reason above.

---

### Export

**Purpose.** Save the crypto currencies as a table.

**Rules.**

- [ ] The columns are `code`, `name`, and `quantity`, in the order asked for.
- [ ] With a year the quantity is of the end of that year, and rows sorted by quantity follow it, as in the list.
      Without a year it is over every year.
- [ ] Rows follow the order of the list.

---

### Import

**Purpose.** Load crypto currencies from a table file.

**Rules.**

- [ ] A file needs the column `code`, and may have `name`; any other column, `quantity` too, is not read.
- [ ] A row whose code is already stored, ignoring case, is a duplicate and is skipped.
- [ ] A row that breaks a rule of the code or the name fails with its reason, and the other rows are imported.
- [ ] An exported file imports back into an empty list as the same crypto currencies.

---

### Quantity

**Purpose.** Show how much of each crypto currency the user holds.

**Workflow.**

1. User buys 1,000 USDT: the quantity of USDT is 1,000.
2. User swaps 970 USDT for 0.01 BTC, a sale of USDT and a buy of BTC: USDT is 30, BTC is 0.01.
3. User sells the 30 USDT: USDT is 0.

**Rules.**

- [ ] The quantity of a crypto currency is all that the [crypto investments](crypto-investments.md) bought of it less
      all that they sold, over every exchange together.
- [ ] The list takes a year: the quantity is then what was held at the end of that year, from the crypto investments
      up to its 31 December. Without a year it is over the crypto investments of every year.
- [ ] It is `0` for a crypto currency without crypto investments, and below zero when more was sold than bought: a
      crypto investment is then missing.
- [ ] It follows every change and deletion of a crypto investment.

---

### Related records

**Purpose.** Show what keeps a crypto currency from being deleted.

**Rules.**

- [ ] The related records of a crypto currency are its crypto investments.
- [ ] A crypto currency without crypto investments has no related records.
