# Fees

## Purpose

Show what an income, a transfer, an investment, or a dividend really cost: the commissions and the taxes charged on
it, and for a transfer the money that was lost in the exchange and that no bank reports.

## Capabilities

- [Linking](#linking) — say which record a commission or a tax was charged on
- [Fees of a record](#fees-of-a-record) — the commissions, the taxes, and the hidden fee of one record
- [Hidden fee](#hidden-fee) — what a transfer lost against the exchange rate
- [Percent](#percent) — the fees against the amount of the record
- [Candidates](#candidates) — the fees a record may have, and the records a fee may be of
- [Transfers that are merged and split](#transfers-that-are-merged-and-split) — where the fees go
- [All data](#all-data) — the links in an exported folder

## Global rules

- [ ] A fee is a [commission](commissions.md) or a [tax](taxes.md). A record is an [income](incomes.md), a
      [transfer](transfers.md), an [investment](investments.md), or a [dividend](dividends.md).
- [ ] A fee is linked to one record at most. A record has any number of commissions and of taxes.
- [ ] Of the taxes only a [withholding tax](taxes.md#global-rules) is linked: a tax withheld from a payment belongs
      to that payment, while an advance or a tax paid for a year belongs to no one record.
- [ ] A fee is never added or deleted from a record: a record only links fees that are stored, and unlinks them.
- [ ] A fee with a record is linked, and one without is unlinked, as a transfer with both sides and with one is.
- [ ] A [refund](refunds.md) of a commission or of a tax that is linked to the fee it gives back is charged on the
      record of that fee, and is linked to a record and unlinked only with it. A refund is never a
      [candidate](#candidates) of a record: it reaches a record through its fee.

---

### Linking

**Purpose.** Say which record a fee was charged on, from the record or from the fee.

**Workflow.**

1. User opens the details of a transfer and adds the commission the bank charged for it.
2. User adds a second commission and a tax of the same transfer.
3. User removes a commission added by mistake; it stays among the commissions.
4. _Alternative:_ user opens the details of a commission and links the record it is for.

**Rules.**

- [ ] Any commission and any tax goes with any record, whatever their dates, currencies, and types.
- [ ] Linking changes no other value of the fee: its institution, type, and whether it is an investment stay.
- [ ] Linking a fee that has a record replaces that record. Several fees are linked in one step.
- [ ] A fee names at most one record: a second one is rejected with `A commission is linked to one record`
      (`A tax is linked to one record`). A record that does not exist is rejected as an id that is not found.
- [ ] A record that is deleted leaves its fees: they stay, linked to nothing. The same holds for a batch delete.
- [ ] Before a deletion the app says how many commissions and taxes of the records stay.
- [ ] The files of Commissions and Taxes, their import, and their bulk update neither read nor write the link.

---

### Fees of a record

**Purpose.** List what one record was charged, each amount as it was taken.

**Rules.**

- [ ] The fees of a record are the commissions and the taxes linked to it, and for a transfer its
      [hidden fee](#hidden-fee).
- [ ] Every fee is in its own currency and with its own date; nothing is converted in the list.
- [ ] The fees are ordered by date. On one date: the fees in the currency of what was sent, then the hidden fee,
      then the fees in the currency of what was received, then any other; a commission before a tax.

---

### Hidden fee

**Purpose.** Show what a transfer lost that no line of a statement names: less arrived than the rate gives.

**Workflow.**

1. User sends 1,000 EUR on 30 March and receives 1,073 USD on 2 April.
2. The rate of 30 March gives 1,080 USD: the hidden fee is 7 USD, dated 2 April.

**Rules.**

- [ ] The hidden fee is the sent amount at the rate of the sent date, less the received amount. It is in the
      received currency, to 2 decimals, and dated the received date.
- [ ] The rate is a stored rate from the sent currency into the received one. In one currency it is `1`: the hidden
      fee is the sent amount less the received amount.
- [ ] A transfer has a hidden fee when it has both sides and is not a [crypto transfer](transfers.md#crypto-transfers).
- [ ] There is no hidden fee without a stored rate, and none when the difference is `0`.
- [ ] It is below zero when more arrived than the rate gives.
- [ ] It is worked out when the fees are read and is never stored. It is not a commission: it is not removed, and
      it is not on the Commissions page.
- [ ] A fee the bank charged as a line of its own is a commission; the hidden fee is only what vanished without one.
      For a transfer that took several days the rate of the sent date leaves a small error.

---

### Percent

**Purpose.** Compare what records cost, whatever the currencies of their fees.

**Rules.**

- [ ] The percent is the sum of the fees of the record against the amount of the record, both brought into the
      chosen currency.
- [ ] The amount of the record is the amount of an income or a dividend, the proceeds of an investment, and the
      sent amount of a transfer, or its only side.
- [ ] Each fee is brought into the chosen currency at the stored rate of its own date, and the record at the rate
      of its own date. The conversion is only for the percent.
- [ ] A linked tax return or refund of a commission, a fee with an amount below zero, lowers the sum: a dividend of
      100 USD with a tax of 15 USD and a return of -5 USD has fees of 10%. The percent is below zero when more came
      back than was charged.
- [ ] There is no percent without a chosen currency, for a record without fees, when a fee or the record has no
      stored rate, and when the amount of the record is `0`.

---

### Candidates

**Purpose.** Offer the fees a record most likely has, so linking is a choice and not a search.

**Rules.**

- [ ] The candidates of a record are the fees of one kind that are linked to nothing; of the taxes, the withholding
      taxes. Without a search text they
      match the record by date and currency; a search text looks further, by the rules below, among the first 1,000
      rows the search of the page finds, and gives 100 at most.
- [ ] **Commissions without a search text** match on the date and in the currency of the record; for a transfer, of
      either side. Those below 10% of the amount they matched come first, then the others; then the newest first.
- [ ] **Taxes without a search text** are taken from money that arrived: they match on the date and in the currency
      of what a transfer received, or of an income, a dividend, or an investment, and only when below 50% of that
      amount; the newest first. A transfer that only sent money has no candidates.
- [ ] **Without a search text** a fee with an account is a candidate of an income or a dividend on that account or
      without one, of a transfer with that account on either side, and of every investment. A fee without an
      account, and a record without one, are not limited. With a search text the account limits nothing, and
      linking takes a fee and a record of any accounts and changes neither.
- [ ] **With a search text** a fee is a candidate when the search of its page finds it and it is dated no earlier
      than the record: than what a transfer sent, or its only side.
  - A commission is in the currency of the record, for a transfer of either side. Its amount is not compared: a
    fixed fee can be more than what was moved.
  - A tax is in the currency of the amount it is taken from, what a transfer received or the amount of any other
    record, and is not above it.
  - Those below 10% (a commission) or 50% (a tax) of the amount in their currency come first, then the newest.
- [ ] From a fee, the candidates are the records of one table by the same rules: a record is offered to a fee when
      the fee would be offered to it.

---

### Transfers that are merged and split

**Rules.**

- [ ] A [merge](transfers.md#merge-and-split) gives the transfer that is kept the fees of both.
- [ ] A split sends each fee with one of the two transfers: a fee in the currency of one side only goes with that
      side; otherwise a fee on the date of one side only goes with that side; otherwise it goes with the sent side.
- [ ] A [refund](refunds.md) linked to the fee it gives back goes where that fee goes, whatever its own date and
      currency.

---

### All data

**Rules.**

- [ ] An exported folder has `refs_commissions.csv` with the columns `commission_row`, `record`, `record_row`, and
      `refs_taxes.csv` with `tax_row`, `record`, `record_row`: a row per linked fee.
- [ ] A row number is the place of a row among the data rows of its file, from 1. `record` is the table of the
      record: `incomes`, `transfers`, `investments`, or `dividends`.
- [ ] An import reads the two files after every table and links the records the rows became.
- [ ] A link whose row was not stored (it failed, or was a duplicate), or that names no row or no table, is not made
      and is counted as failed; the others are made.
- [ ] Importing an exported folder into an empty database gives the same links.
