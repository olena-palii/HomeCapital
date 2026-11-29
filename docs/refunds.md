# Refunds

## Purpose

Keep money that came back next to what it gives back: a refund of a purchase, a return of a tax, a reversal of an
income or a dividend. A refund lowers the totals of its table, is linked to the record it gives back, and is
classified as that record is, so reports stay clean without sorting every refund by hand.

## Capabilities

- [The sign](#the-sign) — a record with an amount below zero is a refund
- [Linking](#linking) — say which record a refund gives back
- [Mirroring](#mirroring) — a linked refund is classified as its original
- [Refunds of a record](#refunds-of-a-record) — what a record gave back, and how much of it
- [Candidates](#candidates) — the records a refund may give back
- [All data](#all-data) — the links in an exported folder

## Global rules

- [ ] Five tables take refunds: [expenses](expenses.md) and [commissions](commissions.md) (a refund),
      [taxes](taxes.md) (a return), [incomes](incomes.md) and [dividends](dividends.md) (a reversal). Transfers and
      investments take no amount below zero.
- [ ] The original of a refund is a record of the same table. A refund has one original at most; a record has any
      number of refunds.
- [ ] A refund holds the link; a record never names its refunds.

---

### The sign

**Purpose.** Tell a refund from any other record without a mark of its own.

**Rules.**

- [ ] A record with an original amount below zero is a refund. A record of `0` is not one.
- [ ] Nothing else marks a refund: a file has it as an amount with a minus, and the list filters the refunds, or the
      others, by the sign.
- [ ] Totals, converted amounts, and sorting carry the sign; see [Expenses](expenses.md#global-rules).

---

### Linking

**Purpose.** Say which record a refund gives back.

**Workflow.**

1. User imports a statement: a purchase of 200 EUR in December and a refund of -50 EUR in January.
2. User opens the details of the refund and links the purchase.
3. User unlinks a refund linked by mistake; both records stay.

**Rules.**

- [ ] Only a refund is linked: linking a record that is not negative is rejected with
      `Only a refund is linked to the expense it gives back`, with the names of the table.
- [ ] The original is not a refund itself: otherwise `A refund is linked to an expense that is not a refund`. A
      record of no id is not found.
- [ ] Linking replaces the original a refund had.
- [ ] A refund and its original may be on any accounts. On linking, the one without an account takes the account of
      the other; two without an account and two with accounts stay as they are. One that cannot take the account,
      for its currency or its broker, is linked and stays without one. After linking, either takes any account.
- [ ] An [External](fees.md#external-fees) tax or commission takes no account from its refund and stays External;
      a refund without an account linked to it stays without one, and is not External by the link.
- [ ] A refund that stops being negative loses its original. A record that becomes a refund loses its refunds. A
      deleted original leaves its refunds, linked to nothing.
- [ ] Nothing else is checked after linking: either record may get any currency, date, or amount, and the link
      stays.
- [ ] The list filters the refunds with an original, or without one. On Commissions and Taxes the same filter also
      reads the record of a fee that is not a refund ([Fees](fees.md#linking)); any other record is in neither
      answer.
- [ ] A file, an import, and a batch update of a table neither read nor write the link.

---

### Mirroring

**Purpose.** Classify a refund as the record it gives back, so a category, a flag, or a stock adds up to what was
really spent or received.

**Workflow.**

1. User links a refund of the category Unknown to a purchase of Clothing; the refund becomes Clothing.
2. User moves the purchase to Sport; the refund follows.
3. User tries to change the category of the refund and is told that it follows the linked expense.

**Rules.**

- [ ] A linked refund has the mirrored values of its original, whatever it had before:

  | Table       | Mirrored values                                                             |
  | ----------- | --------------------------------------------------------------------------- |
  | Expenses    | category, mandatory, regular, subscription                                  |
  | Incomes     | category, passive                                                           |
  | Dividends   | broker, stock                                                               |
  | Commissions | type, investment, withholding, institution, and the record it is charged on |
  | Taxes       | type, country, year, withholding, and the record it is withheld of          |

- [ ] A refund of a commission with an account has the institution of its account, and a reversal of a dividend with
      an account the broker of its account: these two follow the original only for a refund without an account.
      One that loses its account has the institution or the broker of its original again. The same holds in a
      bulk update.
- [ ] A change of the original, alone or in a batch, writes the same values to its refunds.
- [ ] A change of a mirrored value of a linked refund is rejected with `Follows the linked expense`, with the noun of
      the table; its date, amount, currency, and description are changed as usual.
- [ ] A linked refund of a commission or of a tax is charged on the record of its original and follows it to another
      record or to none; linking or unlinking it by itself is rejected with `Follows the linked tax`.
- [ ] A batch update leaves the mirrored values of the linked refunds as they are, changes their other values and
      every other record, and answers how many refunds it left. A refund whose original is in the same batch follows
      it.
- [ ] An unlinked refund keeps its last values and is changed freely again.

---

### Refunds of a record

**Purpose.** Show what a record gave back, and how much of it.

**Rules.**

- [ ] The refunds of a record are listed by date, each with its date, amount, currency, and description.
- [ ] The percent is the sum of the refunds against the amount of the record: a purchase of 200 EUR with refunds of
      -50 EUR and -100 EUR gave back 75%. There is none without refunds, with a refund in another currency, and for a
      record of `0`.
- [ ] A listed record with refunds carries what they give back: their sum as a positive amount in its own currency,
      and none when one of them is in another currency. The record less that sum is its net amount.
- [ ] The original of a refund is given with what names it on its page: the category of an expense or an income, the
      stock of a dividend, the type of a commission or a tax.

---

### Candidates

**Purpose.** Offer the records a refund most likely gives back.

**Rules.**

- [ ] A candidate is a record of the table of the refund that is not a refund, is in the currency of the refund, and
      is dated no later than it.
- [ ] Without a search, a candidate also has a remainder not below the refund. The remainder is its amount less the
      refunds in its currency already linked to it; a refund in another currency takes nothing from it: a purchase of 200 EUR with a refund of -50 EUR has 150 EUR left, so it is a
      candidate for a refund of -150 EUR and not for one of -180 EUR.
- [ ] Without a search, a refund with an account is offered the records on that account and the records without
      one; a refund without an account, the records of every account. A tax return or a refund of a commission
      with an account is also offered the [External](fees.md#external-fees) ones: a return that reached a bank
      account may give back the tax an employer withheld.
- [ ] The records whose remainder is the amount of the refund come first, then the newest first.
- [ ] With a search, the matching records of any amount and any account are candidates, by the same table, sign,
      currency, and date.
- [ ] At most 100 candidates are given, of the 1,000 newest records read.

---

### All data

**Purpose.** Keep the links when all data is exported and imported.

**Rules.**

- [ ] The export of all data writes `refs_refunds.csv`: the table, the row of the refund, and the row of its original,
      by the row numbers of both in the file of that table.
- [ ] The import reads it after every table and after the links of the fees, and links what it names. A row that was
      not stored, a row number of no row, a table without refunds, and a pair that may not be linked are counted as
      failed.
