# Transaction Links

## Purpose

Make the records of the app out of the transactions of imported statements: an expense, an income, a tax, a
commission, a dividend, a side of a transfer, an investment, or a crypto investment. Each such record knows the
transaction it came from, takes its date, currency, and account or institution from it, and the transaction shows whether its records add up to its amount, so the user sees
which transactions still wait.

## Capabilities

- [Status of a transaction](#status-of-a-transaction): Pending, Approved, or Ignored
- [New record](#new-record): make a record of a table out of a transaction
- [Ignore and restore](#ignore-and-restore): set aside a transaction that takes no record
- [A linked record](#a-linked-record): what is locked, and what can still change
- [The transaction changes](#the-transaction-changes): a later import or its undo
- [The transaction goes away](#the-transaction-goes-away): its records go with it
- [Reconciliation](#reconciliation): the page where transactions are reviewed and proposals approved

## Global rules

- [ ] Eight tables take records made of a transaction: [expenses](expenses.md), [incomes](incomes.md),
      [taxes](taxes.md), [commissions](commissions.md), [dividends](dividends.md), each side of a
      [transfer](transfers.md), [investments](investments.md), and [crypto investments](crypto-investments.md).
- [ ] A record is made of at most one transaction, set when the record is made and never changed. A record typed by
      hand has none, and is never linked later.
- [ ] There is no unlink: a record keeps its transaction while both exist.
- [ ] Export All writes no links; `transactions.csv` keeps whether a transaction is
      ignored.

## Shared concept: what a record adds

What a record adds to its transaction, signed: an expense, a tax, and a commission add minus their amount; an income
and a dividend add their amount; an outgoing side of a transfer adds minus its amount, an incoming side its amount; a
buy of an investment or a crypto investment adds minus its amount, a sale its amount. A refund has an amount below
zero, so it adds the other way.

A trade with its fee is an investment and a commission: `-1002.00 USD` is a buy of `1000.00` and a commission of
`2.00`.

---

### Status of a transaction

**Purpose.** Tell at a glance which transactions still wait for records.

**Rules.**

- [ ] Ignored: the user ignored the transaction.
- [ ] Approved: the transaction has records, and what they add equals its amount, compared at two decimals.
- [ ] Pending: every other transaction, also one whose records add up to less or more than its amount.
- [ ] The status is worked out whenever it is read; only Ignored is kept.
- [ ] The time of the status is when the transaction was ignored, or when its newest record was made; a pending
      transaction without records has none.
- [ ] Transactions can be filtered by status, and counted per status within any filter.

---

### New record

**Purpose.** Make a record out of a transaction without typing what the statement already says.

**Workflow.**

1. User opens a pending transaction on Reconciliation and chooses New record and a table.
2. The dialog of the table opens with the date, the currency, and the account of the transaction, and the amount that
   is left, in the sign of the table.
3. User fills the rest and saves; the record is stored with its transaction.

**Rules.**

- [ ] The date, the currency, and the account of the record are those of the transaction, whatever the dialog sends;
      the amount is the one sent.
- [ ] The amount that is left is the amount of the transaction less what its records add: on `+800.00` with an
      income of `1000.00` a tax starts at `200.00`; on `+12.00` an expense starts at `-12.00`, a refund.
- [ ] A transfer takes the outgoing side when what is left is below zero, the incoming side otherwise, with the
      amount without its sign.
- [ ] A dividend is paid through the broker of the account of the transaction. It starts with the stock whose ticker is
      the asset of the transaction; an asset none has starts as the bank wrote it, and Save adds it.
- [ ] An investment is made through the broker of the account of the transaction, a crypto investment at its
      exchange; an account of an institution of another kind answers `Broker must be a broker` or
      `Exchange must be a crypto exchange`. New record offers Investment only for an account of a broker, Crypto
      Investment only for an account of a crypto exchange.
- [ ] A trade is a buy when what is left is below zero, a sale otherwise, with the amount without its sign, whatever
      the dialog sends. It starts with the quantity of the transaction without its sign, and the stock whose ticker,
      or the crypto currency whose code, is the asset of the transaction; an asset none has starts as the bank wrote
      it, and Save adds it. A value the transaction lacks is left empty.
- [ ] An approved transaction takes no record (`Transaction is approved`), an ignored one neither
      (`Transaction is ignored`).
- [ ] An External tax or commission takes no transaction (`External record has no transaction`).
- [ ] Any other rule of the table answers as when the record is added on its own page.

---

### Ignore and restore

**Purpose.** Set aside a transaction that needs no record, such as a card check of `0.00`.

**Workflow.**

1. User selects pending transactions, or opens one, and chooses Ignore.
2. Later, user selects ignored transactions and chooses Restore.

**Rules.**

- [ ] A transaction with records is skipped by Ignore, and counted as skipped.
- [ ] Restore makes an ignored transaction pending again.

---

### A linked record

**Purpose.** Keep a record made of a transaction equal to it.

**Rules.**

- [ ] The date, the currency, and the account of a linked record are locked: an update that changes one fails on
      that field (`Follows the linked transaction`). Sent as they are stored, they change nothing.
- [ ] A linked trade locks its date, currency, broker or exchange, and operation instead; its quantity and its stock
      or crypto currency change as any other value.
- [ ] Every other value of a linked record changes as for any record.
- [ ] The amount of a linked record changes as any other value; its transaction is pending or approved by what its
      records then add up to.
- [ ] Bulk Update leaves the locked values and the amount of linked records as they are and says how many records
      kept them.
- [ ] A side of a transfer is locked alone: the other side changes.
- [ ] A linked refund takes the classification of its original and the locked values of its transaction.
- [ ] Deleting a linked record is the delete of any record; its transaction is pending again when what is left no
      longer adds up.
- [ ] The filter Linked to a transaction keeps the records with a transaction, or without one; a transfer with a
      linked side is linked.
- [ ] Merging two transfers keeps the transaction of each side, and splitting gives them back.
- [ ] The export of a page may include the description of the transaction of each record; an import ignores it.

---

### The transaction changes

**Purpose.** Keep records equal to a transaction a later statement changed.

**Rules.**

- [ ] When a later import changes a transaction, its records take the new date, currency, and account; a trade takes
      the institution of the account as its broker or exchange.
- [ ] The only record of a transaction that added up to its amount takes the new amount, in the sign of its table.
      A trade keeps its operation: when the amount changed its sign, the trade keeps its amount and the transaction is
      pending.
- [ ] Several records keep their amounts, and the transaction is pending when they no longer add up.
- [ ] The undo of the import that changed a transaction gives its records the values of before, by the same rules.

---

### The transaction goes away

**Purpose.** Never leave a record pointing at a transaction that is gone.

**Rules.**

- [ ] Deleting a transaction, alone, in a batch, or by the undo of a statement import, deletes its records, each as
      its own page deletes a record.
- [ ] Of a transfer with two sides only the linked side goes, and the transfer stays with its other side; a transfer
      of that side alone is deleted.
- [ ] A fee or a refund that pointed at a deleted record stays, linked to nothing.
- [ ] The warning of the delete names the records per table: `Also deletes 12 expenses, 2 commissions, and 1 side
of a transfer.`, `Also deletes 1 crypto investment and 2 investments.`
- [ ] Remove All Data deletes the linked records and their transactions.

---

### Reconciliation

**Purpose.** Review transactions by status and make their records in one place.

**Workflow.**

1. User opens Reconciliation: Pending, oldest first, with the count of every tab.
2. User opens a transaction: its bank values, New record, Ignore or Restore, and its Linked Records.
3. User makes, edits, or deletes a record of it, or changes its amount.
4. A transaction that leaves its tab opens the first row left, and a toast says where it went, with Open.

**Rules.**

- [ ] Approved and Ignored show the transaction whose status changed last first.
- [ ] The table has the columns, the search, and the filters of Transactions, without Status; a row has no actions.
- [ ] Pending also has the columns Proposal and Level and the filters Proposal and Level of the
      [proposal](classification-rules.md#proposal); `Several matches` is in the color of an error, and Choice in the
      color of Suggestion.
- [ ] Approve and Ignore are offered for the selection on Pending, without a count, Restore on Ignored; Approve
      follows [Approve for a selection](classification-rules.md#approve).
- [ ] The details of a pending transaction with a proposal have the section Proposal under New record and Ignore,
      above Linked Records: `Proposal`, `Proposal · 3 options`, or `Proposal · Several matches`, with a card per
      match, in the order of the matches, with its result, its level, the lines of the conditions of its rules, the
      names of its rules, Approve, and Edit (none for Ignore). Edit opens New record with the values of the match.
- [ ] A match with a target also has the card of the other transaction: its account, its date, its amount, and its
      description, with an arrow that opens it. It has no Edit: New record makes the same by hand. A refusal of its
      Approve is shown as the service gives it: `Approve the operation first`.
- [ ] A linked record is one card: its kind with an arrow that opens it, the label and the amount on one line, and
      the description under them, two lines at most.
- [ ] A transaction that stays on its tab keeps its details open, with what is left of its amount.
- [ ] The details close when the tab is left empty.
- [ ] An approval that also approved the other side or the target says how many: `2 transactions approved`.
- [ ] The toasts read `Transaction approved`, `Transaction ignored`, `Transaction restored`,
      `Record changed: transaction moved to Pending`, and `Record deleted: transaction moved to Pending`.
- [ ] The details of a linked record show its transaction, with Open transaction, which shows it on Reconciliation
      on the tab of its status.
