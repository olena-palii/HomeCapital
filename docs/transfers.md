# Transfers

## Purpose

Record the money moved between own accounts, to and from cash, and between currencies, as what it is and not as an
expense or an income, with what was sent and what was received each kept on its own and seen in one chosen currency.

## Capabilities

- [Single-transfer CRUD](#single-transfer-crud) — add, update, delete one transfer at a time
- [List and browse](#list-and-browse) — sort, filter, search, paginate, in a chosen currency, with two totals
- [Merge and split](#merge-and-split) — make one transfer of two one-sided ones, and undo it
- [Crypto transfers](#crypto-transfers) — crypto currency bought, sold, swapped, and moved
- [Batch update](#batch-update) — change the type or an account on many transfers
- [Batch delete](#batch-delete) — delete many transfers in one call
- [Export](#export) — export selected transfers as a table with chosen columns
- [Import](#import) — load transfers from a table file, row by row

## Global rules

- [ ] A transfer is one move of money. It has a type and one or two sides: the outgoing side, what was sent from an
      account, and the incoming side, what was received on an account. A side that is not known, such as the other
      side of a row of a bank statement, does not exist.
- [ ] A transfer has at least one side: `A transfer needs at least one side`.
- [ ] Every side has an account, a date, an amount, and a currency; its description is optional. A missing one is
      rejected under its own field: `From account is required`, `Sent date is required`,
      `Received amount is required`.
- [ ] The date, the amount, and the currency of a side follow the rules of [Expenses](expenses.md#global-rules), but
      the amount is greater than 0: `Sent amount must be greater than 0`.
- [ ] An amount has up to 8 decimals: `Sent amount must have 8 decimals or less`. Two amounts are the same when
      they are the same to 8 decimals.
- [ ] A side on a [crypto account](accounts.md#crypto-accounts) is in a [crypto currency](crypto-currencies.md); a
      side on any other account is in a currency of the catalog. See [Crypto transfers](#crypto-transfers).
- [ ] An account is any account of [Accounts](accounts.md), of Cash too. A side whose account has a currency takes
      that currency; another one is rejected with `<CCY> Account is selected`, under the currency of that side.
- [ ] With both sides, the received date is not before the sent date:
      `Received date cannot be before the sent date`.
- [ ] With both sides in one currency, the received amount is not greater than the sent amount:
      `Received amount cannot be greater than the sent amount`, under the received amount. Two currencies have no
      such rule.
- [ ] With both sides, the two accounts are the same account only when the two currencies differ, as for cash
      exchanged at an exchange office; otherwise `From and to accounts are the same`.
- [ ] The type is `transfer`, `atm`, `fx`, or `crypto`. Any other value is rejected with
      `Invalid type: <value>. Expected format: transfer | atm | fx | crypto`.
- [ ] With both sides, a `transfer` is in one currency and an `fx` in two: a transfer of two currencies is rejected
      with `A transfer between two currencies is an FX`, an FX of one with `An FX transfer needs two currencies`.
      Neither belongs to a field. An `atm` and a transfer with one side take any currencies.
- [ ] A new transfer whose type is not given is a `crypto` when a side is on a crypto account, else an `fx` when
      its two sides are in two currencies, else a `transfer`.
- [ ] A transfer of type `atm` moves money between an account of Cash and another account. With both sides, one
      account is of Cash and the other is not: two accounts of Cash are rejected with
      `An ATM transfer needs a bank account on one side`, two accounts that are not of Cash with
      `An ATM transfer cannot have two bank accounts`. Neither belongs to a field. With one side, its account is any
      account.
- [ ] Each side in a currency of the catalog is kept converted into each default currency by its own date, amount,
      and currency, as described in [converted amount](expenses.md#shared-concept-converted-amount). A side in a
      crypto currency is never converted: it has no rate, and none is asked for.
- [ ] The date of a transfer is its sent date, or its received date when it has no outgoing side.
- [ ] A transfer is neither an expense nor an income: it is in no report of expenses.

How moves are recorded:

| Move                                 | Transfer                                                                 |
| ------------------------------------ | ------------------------------------------------------------------------ |
| Between own accounts, one currency   | both sides with the same amount and currency; type transfer              |
| Between own accounts, two currencies | both sides, each with its amount and currency; type fx                   |
| Cash withdrawn at an ATM             | sent from the bank account; received on a Cash account when tracked; atm |
| Cash put on an account               | received on the bank account; sent from a Cash account when tracked; atm |
| Cash exchanged                       | both sides on the same Cash account, in two currencies; type fx          |
| A row of a statement                 | the one side of the account of the statement                             |
| Crypto currency bought or sold       | both sides on one exchange, money on one and crypto on the other; crypto |

The selection model of batch update, batch delete, and export is the
[selection model of Expenses](expenses.md#shared-concept-selection-model).

---

### Single-transfer CRUD

**Purpose.** Let the user enter or correct one transfer.

**Workflow.**

1. User adds a transfer of 100 EUR sent on `2026-03-10` from `Monobank - Black` and 2500 CZK received on
   `2026-03-12` on `Monobank - Koruna`.
2. User adds what a statement shows: 300 EUR received on `Monobank - White`, with no outgoing side.
3. User deletes a transfer they no longer need.

**Rules.**

- [ ] Update accepts a partial set of fields; fields not included keep their current values.
- [ ] The fields of a side that did not exist add that side.
- [ ] Every field of a side sent as none removes that side; an empty description clears it.
- [ ] The rules of a transfer are checked against the transfer as it is after the change.
- [ ] Changing the date, the amount, or the currency of a side updates its converted amounts.
- [ ] Deleting a transfer deletes its sides.

---

### List and browse

**Purpose.** Let the user find transfers and see what was sent and what was received in one currency.

**Rules.**

- [ ] A row has the values of both sides, the date of the transfer, the account of each side as text, and the account
      itself; the values of a side that does not exist are empty.
- [ ] With a default currency, a row also has the amount of each side converted into it, and how its rate was found.
      A side in a crypto currency has neither.
- [ ] A date range keeps a transfer when its sent date or its received date is in the range.
- [ ] Filters: types, accounts, institutions, and types of account (a transfer matches when the account of either
      side is one of the accounts, of one of the institutions, and of one of the types given), currencies (a transfer
      matches when one of them is the currency of either side), an amount range (a transfer matches when its sent
      amount or its received amount is between the bounds, both included; with a side asked for, only the amount of
      that side), sides (`both`: two sides; `one`: one side), and
      a side the transfer has (`outgoing` or `incoming`).
- [ ] Search looks at the dates, the amounts, and the descriptions of both sides.
- [ ] The default order is the date of the transfer, newest first.
- [ ] Sorted by a converted amount, a transfer without that amount comes last in either direction.
- [ ] With a currency, the result has two totals over the matching transfers. `sent` counts the outgoing sides whose
      sent date is in the date range; `received` counts the incoming sides whose received date is in it. A transfer
      sent in the range and received after it counts in `sent` only.
- [ ] Each total has the sum of the converted amounts, the number of sides counted, and how many of them could not
      be converted. In a currency that is not a default one, every counted side is unconverted.
- [ ] A side in a crypto currency is in no total: not in the sum, not in the number of sides, and not among the
      unconverted. The money that bought crypto counts in `sent`, and what it bought is not in `received`.
- [ ] The accounts and the currencies of every transfer, on either side, are listed whatever the year or the filters.

---

### Merge and split

**Purpose.** A bank statement gives one side of a move. Let the user join the two sides imported from two statements
into one transfer, and undo a wrong join.

**Workflow.**

1. User opens a transfer that has only an outgoing side.
2. The app lists the transfers that have only an incoming side and were received within 10 days after it, closest
   amount first.
3. User searches by text to find one further away, and merges the two.
4. _Alternative:_ user splits a transfer with both sides into two one-sided transfers.

**Rules.**

- [ ] The candidates of a transfer with only an outgoing side are the transfers with only an incoming side received
      from its sent date to 10 days after it. The candidates of a transfer with only an incoming side are the
      transfers with only an outgoing side sent from 10 days before its received date to that date.
- [ ] The amount of a candidate is within 10% of the amount of the transfer. An amount in another currency is
      compared in the currency of the transfer, by the stored rate of the date of the candidate, rounded to two
      decimals; a candidate without a stored rate is not one. 100.00 EUR sent has the candidates that received
      90.00 to 100.00 EUR, and 190.00 USD at a rate of 0.5.
- [ ] In one currency the received amount of the pair is never above the sent amount, and the candidate is on
      another account, with a search text too.
- [ ] With a search text the candidates are those the text is found in, and the limits of 10 days and of 10% are
      lifted; money still never arrives before it left. The text is looked for in the dates, the amounts, the descriptions, and
      the account of the candidate as the tables name it: `Monobank - Black •• 1234`.
- [ ] Candidates come closest amount first, then closest date; a candidate without a stored rate comes last.
- [ ] A candidate in another currency carries its amount in the currency of the transfer, `approx_amount`; a
      candidate in the same currency, or without a stored rate, carries none.
- [ ] A transfer with both sides has no candidates.
- [ ] Merge takes one transfer with only an outgoing side and one with only an incoming side, in either order. The
      record with the earlier date is kept, the one added first when the dates are equal; the side of the other
      record moves to it, and the other record is deleted.
- [ ] Each side keeps its account, date, amount, currency, and description.
- [ ] The type of the merged transfer follows its accounts and currencies, whatever the types of the two were: an
      `atm` between an account of Cash and another one, else an `fx` when the two currencies differ, else a
      `transfer`.
- [ ] Merge rejects two transfers of the same side or the transfer itself
      (`A transfer is merged with a transfer of the other side`), a transfer with both sides
      (`Transfer has both sides`), an id no transfer has, and a result that breaks a rule of a transfer, such as an
      incoming side dated before the outgoing one. Nothing is changed then.
- [ ] Split moves the incoming side of a transfer with both sides to a new transfer of the same type.
- [ ] Split rejects a transfer with one side: `Transfer has one side`, and a crypto transfer:
      `A crypto transfer cannot be split`.
- [ ] A merge that is split gives the two transfers back as they were.
- [ ] A merge and a split are each written whole or not at all.
- [ ] The [fees](fees.md#transfers-that-are-merged-and-split) of the transfers follow a merge and a split.

---

### Crypto transfers

**Purpose.** Record what became of the money sent to a crypto exchange: the crypto currency it bought, what that was
swapped for, where it was moved, and the money it was sold for.

**Workflow.**

1. User sends 1,000 EUR from the bank to the account Euro of Binance: a transfer, as between any two accounts.
2. User buys 1,080 USDT on Binance: a crypto transfer from Euro to the crypto account Spot.
3. User swaps USDT for BTC: a crypto transfer from Spot to Spot, in two crypto currencies.
4. User moves BTC to a wallet: a crypto transfer from Spot to the crypto account of another institution.
5. User sells the rest for euros: a crypto transfer from Spot to Euro.

**Rules.**

- [ ] The currency of a side on a crypto account is one of the crypto currencies; anything else is rejected under
      the currency of that side with `<account> takes a crypto currency`.
- [ ] The currency of a side on any other account is a currency of the catalog; a crypto currency is rejected under
      the currency of that side with `<CODE> is a crypto currency`.
- [ ] A crypto transfer has both sides: one side only is rejected with `A crypto transfer needs both sides`, under
      no field.
- [ ] At least one side of a crypto transfer is on a crypto account; otherwise
      `A crypto transfer needs a crypto account`.
- [ ] The pair of a crypto transfer is a crypto account and an account or a card of its exchange (bought, sold),
      one crypto account in two crypto currencies (swapped), or two crypto accounts in one crypto currency
      (moved), of one exchange or of two institutions.
- [ ] A crypto account with an account of money of another institution is rejected with
      `Both accounts must be on the same crypto exchange`.
- [ ] Two crypto accounts in two crypto currencies are rejected: of two institutions with
      `A transfer between exchanges must be in one crypto currency`, of one exchange with
      `A transfer between crypto accounts must be in one crypto currency`.
- [ ] One crypto account on both sides in one crypto currency is rejected as for any transfer:
      `From and to accounts are the same`.
- [ ] A reason of the pair is shown under the account of the incoming side.
- [ ] A crypto account is on no transfer of another type: `A crypto account needs a Crypto transfer`, under the
      account of that side.
- [ ] The rules of every transfer hold: the received date is not before the sent date, and in one crypto currency
      the received amount is not greater than the sent amount.
- [ ] A crypto transfer has both sides, so it is never a candidate of a merge, and it is not split.

---

### Batch update

**Rules.**

- [ ] Changes the type, the from account, and the to account of the selected transfers; any other field is rejected.
- [ ] Every selected transfer the change can be made to is changed. A transfer is kept as it was when it has no side
      for the given account, or when the result breaks a rule of a transfer.
- [ ] The answer says how many transfers were updated and how many were kept.

---

### Batch delete

**Rules.**

- [ ] Deletes the selected transfers with their sides. The commissions and the taxes linked to them stay, linked to
      nothing ([Fees](fees.md#linking)).

---

### Export

**Rules.**

- [ ] Columns: `type`, `from_institution`, `from_account_type`, `from_account`, `from_last_four`, `sent_date`,
      `sent_amount`, `sent_currency`, `sent_description`, `to_institution`, `to_account_type`, `to_account`,
      `to_last_four`, `received_date`, `received_amount`, `received_currency`, `received_description`,
      `sent_converted`, `received_converted`, `currency`.
- [ ] The four columns of the account of a side hold every part of it, and are empty for a side that does not exist,
      so an exported file is imported back into the same accounts.
- [ ] `sent_converted`, `received_converted`, and `currency` hold the converted amounts in a default currency of the
      selection, and are empty without one.

---

### Import

**Purpose.** Let the user bulk-load transfers from a table file without creating duplicates when the same file is
loaded again.

**Rules.**

- [ ] Every exported column except `sent_converted`, `received_converted`, and `currency` is read, and each is
      optional as a column (see [Import formats](import.md)).
- [ ] A row may also give one side by the columns of no side, as a row of a bank statement does: `date`, `amount`,
      `amount_currency`, `description`, and the account by `institution`, `account_type`, `account`, and
      `last_four`. Its `direction` says which side they are: `outgoing` or `incoming`, in any case; any other value
      is rejected with `Invalid direction: <value>. Expected format: outgoing | incoming`.
- [ ] With a direction the sign of `amount` is dropped: `-75` incoming is 75 received.
- [ ] Without a direction the sign of `amount` says it: an amount that is negative or zero is outgoing, any other
      incoming. The amount is then taken without its sign, so a zero amount fails as an amount of a side does.
- [ ] A direction alone, with none of these columns, gives no side.
- [ ] A value of a side given by its own column stands; the columns of no side fill only what the row leaves blank
      there. A row may so give one side as a statement does and the other side by its own columns.
- [ ] A row has a side when any cell of that side is not blank; the side then follows the rules of a side.
- [ ] A side of a row with no date of its own takes the `date` of no side, else the date of the other side: a file
      with one date column gives both sides that date. A `date` alone gives no side.
- [ ] A side of a row with no description of its own takes the `description` of no side: a file with one
      description column gives it to both sides. A `description` alone gives no side.
- [ ] A row with no side fails with `A transfer needs at least one side`.
- [ ] The account of a side is the stored account its four cells name, found as
      [Accounts](accounts.md#finding-an-account) describes, with the roles `from account` and `to account`.
- [ ] A side whose cells name no account, or several, fails the row with the reason:
      `Couldn't find the from account by institution=Monobank, name=Blak`. Each such side gives its own reason.
- [ ] Nothing is added: neither an account nor an institution.
- [ ] A row keeps every rule of a transfer.
- [ ] A row with both sides is already stored when the type and every value of both sides match a stored transfer,
      whatever parts name the accounts.
- [ ] A row with one side is already stored when a stored transfer has that side with the same account, date,
      amount, currency, and description, whatever its other side and its type are: a statement loaded again adds
      nothing after its transfers were linked.
- [ ] Rows are counted: of N identical rows, those already stored are skipped.
