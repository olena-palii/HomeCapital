# Fees

## Purpose

Show what an income, a transfer, an investment, a crypto investment, or a dividend really cost: the commissions and
the taxes charged on it, and for a transfer the money that was lost in the exchange and that no bank reports.

## Capabilities

- [Linking](#linking) — say which record a commission or a tax was charged on
- [External fees](#external-fees) — a fee taken before the money reached any account
- [Fees of a record](#fees-of-a-record) — the commissions, the taxes, and the hidden fee of one record
- [Hidden fee](#hidden-fee) — what a transfer lost against the exchange rate
- [Hidden fees of a period](#hidden-fees-of-a-period) — the losses of the transfers received in a period, for reports
- [External adjustments](#external-adjustments) — what External fees took from incomes and dividends, for reports
- [Linked taxes](#linked-taxes) — the taxes linked to incomes and dividends, for reports
- [Fees of investing](#fees-of-investing) — the commissions and the taxes of investing of a period, for reports
- [Percent](#percent) — the fees against the amount of the record
- [Candidates](#candidates) — the fees a record may have, and the records a fee may be of
- [Transfers that are merged and split](#transfers-that-are-merged-and-split) — where the fees go
- [All data](#all-data) — the links in an exported folder

## Global rules

- [ ] A fee is a [commission](commissions.md) or a [tax](taxes.md). A record is an [income](incomes.md), a
      [transfer](transfers.md), an [investment](investments.md), a [crypto investment](crypto-investments.md), or a
      [dividend](dividends.md).
- [ ] A fee is linked to one record at most. A record has any number of commissions and of taxes.
- [ ] Only a withholding fee is linked: a [withholding tax](taxes.md#global-rules) or a
      [withholding commission](commissions.md#global-rules). A fee withheld from a payment belongs to that payment,
      while an advance, a tax paid for a year, or a fee for holding an account belongs to no one record. Linking
      another fee is rejected with `Only a withholding tax is linked to a record`
      (`Only a withholding commission is linked to a record`), from the fee, from the record, and when adding or
      changing it; unlinking takes any fee.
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

- [ ] Any withholding commission and any withholding tax goes with any record, whatever their dates, currencies, and
      types.
- [ ] Linking changes no other value of the fee: its institution and type stay, and so does whether it is an
      investment, except that a commission linked to a dividend or to an investment becomes one; one linked to a
      crypto investment keeps it as it was. Unlinking leaves whether it is an investment as it was.
- [ ] Linking a fee that has a record replaces that record. Several fees are linked in one step.
- [ ] A fee names at most one record: a second one is rejected with `A commission is linked to one record`
      (`A tax is linked to one record`). A record that does not exist is rejected as an id that is not found.
- [ ] A record that is deleted leaves its fees: they stay, linked to nothing. The same holds for a batch delete.
- [ ] Before a deletion the app says how many commissions and taxes of the records stay.
- [ ] The files of Commissions and Taxes, their import, and their bulk update neither read nor write the link.

---

### External fees

**Purpose.** Record what was taken from a payment before it reached any account of the user, such as the fee of an
intermediary bank or the tax an employer withheld, without leaving the fee waiting for an account.

**Workflow.**

1. User receives 980 EUR of a wire of 1,000 EUR and adds a commission of 20 EUR with the account External.
2. User links the commission to the income of 980 EUR: its fees are 2%, of the 1,000 EUR that were paid.

**Rules.**

- [ ] A commission or a tax may be External: taken before the money reached any account. A fee that does not say so
      is not External.
- [ ] An External fee has no account: one with an account is rejected with
      `External record cannot have an account`, also when an account is set on a stored External fee, alone or in
      a batch update, unless the same update ends its being External.
- [ ] External is not the account Unknown. A fee of Unknown waits for its account; an External fee needs none.
- [ ] An External fee is always a withholding fee, whatever was sent when adding, changing, batch updating, or
      importing it. A fee that stops being External stays a withholding fee.
- [ ] An External commission takes the institution its type takes, as any commission without an account.
- [ ] The account filter of Taxes and of Commissions accepts External next to Unknown and the accounts: External
      shows the External fees, and Unknown the fees without an account that are not External. The account type and
      institution filters leave both out.
- [ ] Sorted by account, the fees of Unknown come first, then the External fees, then the accounts in their order.
- [ ] Before a batch update, fees that are all External share External; External and Unknown fees together share
      no account.
- [ ] A file has the column `external`, written `Yes` or `No`; the account columns of an External fee are empty. In
      an import a blank cell, or no such column, is no, and a row that is External and names an account fails with
      the reason above. `external` is not part of what makes two rows the same.
- [ ] The **whole amount** of an income or a dividend is what was paid before anything was taken outside the
      accounts: the amount of the record plus the External fees linked to it that are charges, those with an amount
      above zero. The [percent](#percent) and the [candidates](#candidates) measure fees against it.
- [ ] A [refund](refunds.md) of an External fee is not External by its link: it has its own account, or none.
- [ ] A tax return or a refund of a commission that is External itself is a withholding fee of its own, whatever
      the fee it gives back is; one that stops being External follows that fee again.
- [ ] A record a refund is offered, or is linked to, says whether it is External.

---

### Fees of a record

**Purpose.** List what one record was charged, each amount as it was taken.

**Rules.**

- [ ] The fees of a record are the commissions and the taxes linked to it, and for a transfer its
      [hidden fee](#hidden-fee).
- [ ] Every fee is in its own currency and with its own date; nothing is converted in the list.
- [ ] Every fee says whether it is [External](#external-fees); the hidden fee never is.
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
- [ ] The [External](#external-fees) fees linked to the transfer that are charges are taken out of it, each brought
      into the received currency at the stored rate of its own date: what they took has a line of its own. A
      transfer of 1,000 EUR that arrived as 980 EUR with a linked External commission of 20 EUR has no hidden fee
      and fees of 2%. A fee on an account, and an External fee below zero, do not change the hidden fee.
- [ ] The rate is a stored rate from the sent currency into the received one. In one currency it is `1`: the hidden
      fee is the sent amount less the received amount.
- [ ] A transfer has a hidden fee when it has both sides.
- [ ] There is no hidden fee without a stored rate, of the transfer or of a linked External fee, and none when the
      difference is `0`.
- [ ] It is below zero when more arrived than the rate gives.
- [ ] It is worked out when the fees are read and is never stored. It is not a commission: it is not removed, and
      it is not on the Commissions page.
- [ ] A fee the bank charged as a line of its own is a commission; the hidden fee is only what vanished without one.
      For a transfer that took several days the rate of the sent date leaves a small error.

---

### Hidden fees of a period

**Purpose.** Let a report total what transfers lost in a period, and say at which institution.

**Rules.**

- [ ] The transfers are those received in the period, whenever they were sent.
- [ ] Each hidden fee follows the rules of the [hidden fee](#hidden-fee), External fees linked to the transfer
      included.
- [ ] Only a loss counts: a hidden fee of 0.01 or more in the received currency. A transfer that received more than
      the rate gives is left out.
- [ ] Each is converted into the report currency at the stored rate of the received date, and belongs to the account
      that received and its institution.
- [ ] A hidden fee without a rate into the report currency counts as 0 and is named, as the
      [rate quality](reports.md#shared-concept-rate-quality) of reports says.
- [ ] The hidden fees come by received date, then by transfer, with their total.

---

### External adjustments

**Purpose.** Let a report count the [whole amount](#external-fees) of incomes and dividends, in one currency.

**Rules.**

- [ ] The adjustment of an income or a dividend is the sum of the External commissions and taxes linked to it that
      are charges, those with an amount above zero, each converted at the stored rate of its own date.
- [ ] The whole amount of a record in a report is its converted amount plus its adjustment.
- [ ] A fee on an account, an External fee below zero, and a fee of another record are not part of it; a record
      without External charges has no adjustment.
- [ ] An External charge without a rate counts as 0 and is named, as the
      [rate quality](reports.md#shared-concept-rate-quality) of reports says.

---

### Linked taxes

**Purpose.** Let a report count the taxes each income or dividend paid, in one currency.

**Rules.**

- [ ] The linked taxes of an income or a dividend are the sum of the taxes linked to it, External or on an account,
      returns with their sign, each converted at the stored rate of its own date.
- [ ] A commission and a tax of another record are not part of it; a record without linked taxes has none.
- [ ] Read together with the [External adjustments](#external-adjustments), an External tax is part of both, and a
      fee without a rate is named once.
- [ ] A linked tax without a rate counts as 0 and is named, as the
      [rate quality](reports.md#shared-concept-rate-quality) of reports says.

---

### Fees of investing

**Purpose.** Let a report count what investing cost in a period, and of which trade or dividend each fee was.

**Rules.**

- [ ] The commissions of investing are those dated in the period with the investment mark, of every type, External
      or on an account, linked to a record or not; a commission without the mark is not one of them.
- [ ] The taxes of investing are those dated in the period that are linked to a dividend or to an investment; a tax
      linked to an income, to a transfer, or to nothing is not one of them.
- [ ] Each is converted at the stored rate of its own date, refunds and returns with their sign, and comes with the
      investment or the dividend it is linked to, its institution (of a commission), its account, whether it is
      External, its original amount and currency, and whether it has a rate.
- [ ] A fee of investing without a rate counts as 0 and is named, as the
      [rate quality](reports.md#shared-concept-rate-quality) of reports says.

---

### Percent

**Purpose.** Compare what records cost, whatever the currencies of their fees.

**Rules.**

- [ ] The percent is the sum of the fees of the record against the amount of the record, both brought into the
      chosen currency.
- [ ] The amount of the record is the [whole amount](#external-fees) of an income or a dividend, the proceeds of an
      investment or a crypto investment, and the sent amount of a transfer, or its only side.
- [ ] An income of 800 EUR with an External tax of 200 EUR has fees of 20%, of 1,000 EUR; an income of 780 EUR with
      an External tax of 200 EUR, an External commission of 20 EUR, and a commission of 5 EUR on an account has
      fees of 22.5%. A dividend of 10 USD with a tax of 1.50 USD on an account, or of Unknown, has fees of 15%.
- [ ] An External fee below zero lowers the sum and is not in the whole amount.
- [ ] Each fee is brought into the chosen currency at the stored rate of its own date, and the record at the rate
      of its own date. The conversion is only for the percent.
- [ ] When every fee of the record is in the currency of the record, nothing is converted and no rate is needed:
      the dates and the chosen currency change nothing. An income of 80 USD with an External commission of 20 USD
      dated two days later has fees of 20%. One fee in another currency brings every amount into the chosen
      currency again.
- [ ] A linked tax return or refund of a commission, a fee with an amount below zero, lowers the sum: a dividend of
      100 USD with a tax of 15 USD and a return of -5 USD has fees of 10%. The percent is below zero when more came
      back than was charged.
- [ ] There is no percent without a chosen currency, for a record without fees, when a fee or the record has to be
      converted and has no stored rate, and when the amount of the record is `0`: a reversed income of -200 EUR with an External tax of
      200 EUR has none.

---

### Candidates

**Purpose.** Offer the fees a record most likely has, so linking is a choice and not a search.

**Rules.**

- [ ] The candidates of a record are the withholding fees of one kind that are linked to nothing. Without a search
      text they
      match the record by date and currency; a search text looks further, by the rules below, among the first 1,000
      rows the search of the page finds, and gives 100 at most.
- [ ] **Commissions without a search text** match on the date and in the currency of the record; for a transfer, of
      either side. Those below 10% of the amount they matched come first, then the others; then the newest first.
      For an income and a dividend that amount is the [whole amount](#external-fees).
- [ ] **Taxes without a search text** are taken from money that arrived: they match on the date and in the currency
      of what a transfer received, or of an income, a dividend, an investment, or a crypto investment, and only when
      below 50% of that
      amount; the newest first. A transfer that only sent money has no candidates.
- [ ] **For an income and a dividend** that amount is the [whole amount](#external-fees), counting the External
      fees in the currency of the record only, and an External fee that is not linked yet counts in it too: an
      External tax of 400 EUR is a candidate of an income of 600 EUR, and a tax of 400 EUR on an account is not.
- [ ] **Without a search text** a fee with an account is a candidate of an income or a dividend on that account or
      without one, of a transfer with that account on either side, and of every investment and crypto investment. A
      fee without an
      account, an External one among them, and a record without one, are not limited. With a search text the account limits nothing, and
      linking takes a fee and a record of any accounts and changes neither.
- [ ] **With a search text** a fee is a candidate when the search of its page finds it and it is dated no earlier
      than the record: than what a transfer sent, or its only side.
  - A commission is in the currency of the record, for a transfer of either side. Its amount is not compared: a
    fixed fee can be more than what was moved.
  - A tax is in the currency of the amount it is taken from, what a transfer received or the amount of any other
    record, and is not above it. For an income and a dividend that amount is the [whole amount](#external-fees):
    an External tax of 500 EUR is found for an income of 400 EUR.
  - Those below 10% (a commission) or 50% (a tax) of the amount in their currency come first, then the newest.
- [ ] From a fee, the candidates are the records of one table by the same rules: a record is offered to a fee when
      the fee would be offered to it. A fee that is not a withholding fee has none.
- [ ] A record a fee is offered, or is linked to, comes with its description when it has one; a transfer with the
      descriptions of both sides.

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
      record: `incomes`, `transfers`, `investments`, `crypto_investments`, or `dividends`.
- [ ] An import reads the two files after every table and links the records the rows became.
- [ ] A link whose row was not stored (it failed, or was a duplicate), or that names no row or no table, is not made
      and is counted as failed; the others are made.
- [ ] Importing an exported folder into an empty database gives the same links.
