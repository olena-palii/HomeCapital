# Commissions

## Purpose

Record the fees the bank or the broker charged, when, in which currency, and of which kind, and see every amount in
one chosen currency, so fees in several currencies can be compared and totalled.

## Capabilities

- [Single-commission CRUD](#single-commission-crud) — add, update, delete one commission at a time
- [List and browse](#list-and-browse) — sort, filter, search, paginate, in a chosen currency, with a total
- [Batch update](#batch-update) — change date, currency, type, investment, withholding, institution, or description on many commissions
- [Batch delete](#batch-delete) — delete many commissions in one call
- [Export](#export) — export selected commissions as a table with chosen columns
- [Import](#import) — load commissions from a table file, row by row

## Global rules

- [ ] A commission may be made of a transaction on Reconciliation: it takes its date, currency, and account, which
      stay locked while the transaction is there, and the amount it was made with, which may change. The details show the
      transaction, and the filter Linked to a transaction keeps the commissions with one, or without one; see
      [Transaction Links](transaction-links.md#a-linked-record).
- [ ] A commission has a date, an original amount, and an original currency; type, investment, institution, and description are optional.
- [ ] The type is one of `atm`, `banking`, `broker`, and `unknown`, shown as ATM, Banking, Broker, and Unknown.
      A commission without a type is stored as `unknown`.
- [ ] A commission is marked as an investment when it was paid for investing. A Broker commission, and a commission
      linked to a dividend or to an investment, is always an investment, whatever was sent when adding, changing,
      batch updating, importing, or linking it; any other commission is an investment only when marked, and is not one
      when left unmarked. A commission that loses its link to a dividend or to an investment stays an investment until
      it is changed.
- [ ] A commission is a withholding commission when it was charged on a payment or a trade as it was made, such as
      the fee of a wire or of a trade. A commission that does not say so is one; one that says it is not is a fee for
      holding the account, such as a custody or a monthly card fee. The type sets nothing of it. The list filters the
      withholding commissions, or the others.
- [ ] A commission may have an account, by the rules of the
      [account of a record](expenses.md#shared-concept-account-of-a-record).
- [ ] A commission may be [External](fees.md#external-fees): taken before the money reached any account, such as
      the fee of an intermediary bank. It has no account, takes the institution its type takes, and is always a
      withholding commission.
- [ ] The institution of a commission with an account is the institution of that account; a different institution
      sent with it is rejected with `Institution must be the institution of the account`. ATM, Banking, and Unknown
      commissions take an account of any institution. A Broker commission takes only an account of a broker:
      otherwise `Institution must be a broker` under the account, also when a commission is changed to Broker or
      changed in bulk, and for a linked refund of a Broker commission.
- [ ] A commission does not become a Broker commission while a linked refund of it is on an account of no broker:
      the change is rejected under the type with
      `A refund of the commission is on an account that is not of a broker`, unless the same bulk update moves the
      refund to an account of a broker.
- [ ] A commission that loses its account keeps its institution when the rule of its type takes it, and loses it
      otherwise.
- [ ] Without an account, the institution is a bank for ATM and Banking commissions and a broker for Broker
      commissions; a commission of type Unknown has none. Any other institution is rejected with `Institution must be a bank` or
      `Institution must be a broker`, and an institution on an Unknown commission with
      `Institution is not allowed for an unknown type`. A commission may have no institution.
- [ ] Dates, original amounts, original currencies, the source of a commission, and the converted amounts follow the
      same rules as [Expenses](expenses.md#global-rules). A commission is converted like an expense (see
      [Shared concept: converted amount](expenses.md#shared-concept-converted-amount)). A commission with an amount
      below zero is a refund: a commission that came back. Linked to a record, it lowers the fees of that record (see
      [Fees](fees.md#percent)).
- [ ] A withholding commission may be linked to the income, transfer, investment, crypto investment, or dividend it
      was charged on, one at most; see [Fees](fees.md#linking). Any other commission is linked to nothing: linking one is rejected with
      `Only a withholding commission is linked to a record`, and a commission that stops being a withholding
      commission loses its record. The list filters the commissions with a record, or without one; both leave out the
      commissions that are not withholding commissions, so those without a record are the ones waiting for their
      record. Each listed commission carries its record. A file, an import, and a batch update neither read nor write
      the link.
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
- [ ] Sending an empty description or an empty institution in an update clears it.
- [ ] Changing the type of a commission whose institution is of another kind than the new type needs is rejected.
- [ ] A type that is not one of the four types is rejected with the list of types.
- [ ] Changing the date, amount, or currency updates the converted amounts.

---

### List and browse

**Purpose.** Let the user find and review commissions, with every amount shown in one chosen currency.

**Workflow.**

1. User picks a default currency and browses commissions, newest first.
2. User filters by a date range, by original amount, by original currency, by institution, by type, and by investment.
3. User searches for "card".

**Rules.**

- [ ] Listing, sorting, the original amount filter, pagination, the converted amount, and the summary work as for
      [Expenses](expenses.md#list-and-browse); the summary is the sum of the converted amounts of all matching
      commissions and the number of unconverted ones.
- [ ] Listing returns commissions by date descending, then by the order they were added, newest first, by default.
- [ ] A listed commission with an institution carries the name and the kind of that institution. Sorting by
      institution orders commissions by the name of the institution, ignoring case.
- [ ] The type filter accepts any number of types and shows commissions of any selected type; selecting none shows
      all commissions.
- [ ] The investment filter shows all commissions, only investments, or only those that are not.
- [ ] The institution filter accepts any number of institutions and shows the commissions of any of them; selecting
      none shows all commissions.
- [ ] The institutions to filter by are those of every commission, whatever the year or the filters, each once.
      Commissions without an institution add none.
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
- [ ] Date, account, External, original currency, type, investment, withholding, institution, and description can be changed; changing the original
      amount on many commissions at once is rejected with `Batch update is not supported for original_amount field`.
- [ ] A Broker commission, and a commission the update leaves linked to a dividend or to an investment, stays an
      investment whatever investment value the update sets.
- [ ] An institution set in a batch update must be of the kind the type of every selected commission needs: the type
      the update sets, or else its own. Otherwise the update is rejected with the reason of the
      [institution rule](#global-rules) and changes nothing. An empty institution clears it on every selected
      commission.
- [ ] Without an institution in the update, a commission whose new type needs another kind of institution loses its
      institution.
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
- [ ] Columns can be `date`, `original_amount`, `original_currency`, `amount`, `currency`, `type`, `investment`,
      `withheld`, `institution`, `account_type`, `account`, `last_four`, `external`, and `description`. `account_type`,
      `account`, and `last_four` name the account of the institution; `withheld` and `external` are `Yes` or `No`. An empty column list, a repeated column, or any other column is rejected with a clear error.
- [ ] `type` is written with a capital first letter (`Atm`, `Banking`, `Broker`, `Unknown`); `institution` is written as the code of the institution, or its name when it has no code; `amount` and `currency` show the
      converted amount and its currency, and `amount` is empty when there is no rate or no default currency was
      chosen.
- [ ] An export with the columns `date`, `original_amount`, `original_currency`, `type`, `investment`, `withheld`,
      `institution`, and `description` can be imported back as is.

---

### Import

**Purpose.** Let the user bulk-load commissions from a table file without creating duplicates when the same file is
loaded again. Each row is validated on its own so bad rows never block the rest.

**Workflow.**

1. User picks a table file whose header names the columns `date`, `original_amount`, and `original_currency`, and
   optionally `type`, `investment`, `withheld`, `institution`, `external`, and `description`, or says which file column holds each of them (see
   [Import formats](import.md)).
2. The app validates each row.
3. Rows already stored are skipped; the rest are added and converted.
4. The app reports how many rows were imported, skipped as duplicates, and failed, a table of the rows skipped as
   duplicates, and an error table with each failed row and the reason.

**Rules.**

- [ ] Dates and amounts, missing columns, and bad rows follow the rules of the
      [Expenses import](expenses.md#import).
- [ ] A type is read ignoring case and singular or plural: `atm` and `ATMs` are both ATM. A blank or missing type
      cell gives `unknown`; a type that matches none of the four is a failed row.
- [ ] Investment is read as yes or no; a blank or missing cell is no, and yes for a Broker commission.
- [ ] Withheld is read as yes or no; a blank or missing cell is yes, unlike for taxes, where it is no. An External
      row is a withholding commission whatever `withheld` says. `withheld` is not part of what makes two commissions
      the same.
- [ ] Institution is found by code or name ignoring case, without adding one: an unknown institution is a failed row,
      as is one of the wrong kind for the type.
- [ ] The account of a row is looked up only when the row gives `account` or `last_four`, together with its
      institution and `account_type`; a row with the institution alone has the institution and the account Unknown.
- [ ] Two commissions are the same when date, original amount (to 2 decimals), original currency, type, institution,
      and description (ignoring surrounding spaces; blank and missing are the same) match.
- [ ] With some identical commissions already stored and more in the file, only the extra ones are added: importing
      the same file twice adds nothing the second time.
- [ ] An imported commission never replaces a stored one, so the updated count is always zero.
