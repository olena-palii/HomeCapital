# Transaction Links

## Purpose

Make the records of the app out of the transactions of imported statements: an expense, an income, a tax, a
commission, a dividend, a side of a transfer, an investment, a crypto investment, or the opening or a repayment of
a debt. Each such record knows the
transaction it came from, takes its date, currency, and account or institution from it, and the transaction shows whether its records add up to its amount, so the user sees
which transactions still wait.

## Capabilities

- [Status of a transaction](#status-of-a-transaction): Pending, Approved, or Ignored
- [New record](#new-record): make a record of a table out of a transaction
- [Ignore and restore](#ignore-and-restore): set aside a transaction that takes no record
- [A linked record](#a-linked-record): what is locked, and what can still change
- [Split of a record](#split-of-a-record): split a part off an expense, an income, or a tax, and the transaction stays approved
- [The transaction changes](#the-transaction-changes): a later import or its undo
- [The transaction goes away](#the-transaction-goes-away): its records go with it
- [Undo of an approval](#undo-of-an-approval): take back what Approve did, for one transaction or for many
- [Reconciliation](#reconciliation): the page where transactions are reviewed and proposals approved

## Global rules

- [ ] Nine tables take records made of a transaction: [expenses](expenses.md), [incomes](incomes.md),
      [taxes](taxes.md), [commissions](commissions.md), [dividends](dividends.md), each side of a
      [transfer](transfers.md), [investments](investments.md), [crypto investments](crypto-investments.md), and the
      openings and repayments of [debts](debts.md).
- [ ] A record is made of at most one transaction, set when the record is made and never changed. A record typed by
      hand has none, and is never linked later.
- [ ] There is no unlink: a record keeps its transaction while both exist.
- [ ] Export All writes no links; `transactions.csv` keeps whether a transaction is
      ignored.

## Shared concept: what a record adds

What a record adds to its transaction, signed: an expense, a tax, and a commission add minus their amount; an income
and a dividend add their amount; an outgoing side of a transfer adds minus its amount, an incoming side its amount; a
buy of an investment or a crypto investment adds minus its amount, a sale its amount; a debt record adds its amount in
the sign of its transaction. A refund has an amount below
zero, so it adds the other way.

A trade with its fee is an investment and a commission: `-1002.00 USD` is a buy of `1000.00` and a commission of
`2.00`.

---

### Status of a transaction

**Purpose.** Tell at a glance which transactions still wait for records.

**Rules.**

- [ ] Ignored: the user ignored the transaction.
- [ ] Approved: the transaction has records, and what they add equals its amount, compared at two decimals.
- [ ] Pending: every other transaction, also one whose records add up to less or more than its amount, one whose
      [review](classification-rules.md#vacations) is open: its expense adds up, and the app asks about its category,
      and one approved or ignored that the bank [changed](classification-rules.md#changes-of-the-bank) so that the rules
      give it another result.
- [ ] The status is worked out whenever it is read; only Ignored is kept.
- [ ] The time of the status is when the transaction was ignored, when its review was answered, or when its newest record
      was made; a pending transaction without records has none.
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
- [ ] An approved transaction takes no record (`Transaction is approved`), also while its review is open, an ignored one neither
      (`Transaction is ignored`).
- [ ] An External tax or commission takes no transaction (`External record has no transaction`).
- [ ] New record offers Debt, which opens a debt of the transaction, and Debt Repayment, which repays an open debt
      (see [Debts](debts.md#open-a-debt-of-a-transaction)).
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

### Split of a record

**Purpose.** Split a purchase of several kinds, or an income or a tax of several parts, into records of their own
without making the transaction pending.

**Workflow.**

1. User opens a transaction on Reconciliation and chooses Split on the card of an expense, an income, or a tax;
   alternatively, opens the record on Expenses, Incomes, or Taxes and chooses Split in its details.
2. The dialog `Split Expense`, `Split Income`, or `Split Tax` opens with the values of the record, its description,
   and the amount empty.
3. User types the amount of the part, changes its category, or the type and the base of a tax, and chooses Split.
4. The part is stored as a record of the same transaction and table, and its amount is taken off the record split.

**Rules.**

- [ ] Split is offered on Reconciliation and in the details of Expenses, Incomes, and Taxes, for an expense, an
      income, and a tax that is not a linked refund; a linked refund follows its
      original (`Refund follows its original`), and a record without a transaction has none
      (`Record has no transaction`).
- [ ] The amount of the part is above 0 and below that of the record split, in its sign: `Must be greater than 0`, or
      `Must be less than 50.00` on a record of `50.00`.
- [ ] The date, the currency, and the account of the part are those of the transaction, whatever the dialog sends.
- [ ] The part and the new amount of the record split are written together, or neither: a refusal of the table for the
      part writes nothing.
- [ ] What the records add up to does not change, so the transaction keeps its status.
- [ ] The record split keeps its refunds, its commissions and its taxes, and what it is linked to. The part is linked
      to nothing.
- [ ] A part may be split again, one part at a time.
- [ ] A split is a write of the user: the record split is edited when an approval made it. The part is a record made
      by hand: an undo of an approval never deletes it, and Undo approval of one transaction leaves it, with the
      transaction pending.
- [ ] The History shows the part as a record made by hand at the time of the split, and the record split as edited
      when an approval made it.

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

### Undo of an approval

**Purpose.** Take back the records a wrong rule and Approve made, without finding them on the pages of their tables.

**Workflow.**

1. User chooses Undo in the toast of Approve, of one match or for a selection, to undo the whole approval.
2. Later, user opens Approved, filters it by who approved, by the date of the approval, or by a rule, selects transactions and chooses Undo, or opens
   one and chooses Undo approval.
3. The app says what is deleted, what is restored, and what stays, and on Undo does it.

**Rules.**

- [ ] Every approval is remembered: its time, who made it, the rules of each match, and what it did with each transaction.
- [ ] An approval is Automatic when a rule with auto approval made it, at an import or at the save of the rule, and Manual
      otherwise. A transaction approved by New record, or ignored by Ignore, is Manual.
- [ ] Undo deletes the record Approve made of a transaction, which is pending again and gets the proposal the rules
      give now. The rules stay as they are.
- [ ] The answer of a [review](classification-rules.md#vacations) is the last approval of its transaction: the source, the
      rules, the time, and the edit are those of the answer. An answer that keeps the category has the rules of the
      approval that made the expense; an expense made by New record has none then.
- [ ] Undo takes back the last approval. Undo of an answer gives the expense its previous category, keeps its other
      values, deletes nothing, and opens the review again while Vacations still fits it. The approval that made the
      expense holds again, and can be undone next.
- [ ] The answer of a review of the [bank](classification-rules.md#changes-of-the-bank) is the last approval too. Undo of
      Keep as is opens the review again. Undo of an option of the rules deletes what it made, and makes the record it
      replaced again, with its values, its approval, its source, and its edit; an ignored transaction is ignored again.
      The review is open again. What went back to Pending with the old record stays there and gets its proposal again.
      The dialog says `Makes 3 replaced records again.`
- [ ] Undo also undoes what is linked to the record now, when Approve made it: its refunds, its commissions and its
      taxes, and the other side of its transfer. Undo of a refund, a commission, or a tax leaves the record it is linked
      to.
- [ ] A record made by hand is never undone. One linked to an undone record stays, linked to nothing; a side of a
      transfer made by hand stays as a transfer of one side.
- [ ] A record is edited when the user wrote it after its approval: by an edit, a bulk update, or a link, a merge, or a
      split made by hand; a merge and a split are an edit of both sides. One that only follows a transaction is not: its
      own or the one of a record linked to it, changed by an import or by the undo of one, or deleted.
- [ ] An answer and its undo are no edit of the expense.
- [ ] Undo of a selection leaves an edited record, with every record it would undo together with it, and the category of
      an expense edited after its answer. Undo approval of one transaction deletes an edited record too, after a
      warning, and gives an edited expense its previous category.
- [ ] An expense whose previous category was deleted is left as it is, and counted with those that stay. An answered
      expense that goes with a record it is linked to is deleted with its answer.
- [ ] A stock or a crypto currency Approve added stays on its list.
- [ ] An undo is done whole or not at all.
- [ ] Undo in the toast of Approve also restores the transactions the approval ignored. One restored since, and ignored
      again by hand, stays ignored.
- [ ] On Ignored, a transaction is found by the same filters, and goes back with Restore.
- [ ] The filter Approval keeps the Manual or the Automatic ones; Approved From and Approved To those approved or ignored within the days,
      both counted, an empty end open; Rule has the rules of all approvals, a deleted rule too. They join.
- [ ] Export All writes no approvals, and Remove All Data deletes them.

---

### Reconciliation

**Purpose.** Review transactions by status and make their records in one place.

![Reconciliation of the demo](screenshots/reconciliation.png)

**Workflow.**

1. User opens Reconciliation: Pending, oldest first, with the count of every tab.
2. User opens a transaction: its bank values, New record, Ignore or Restore, its Linked Records, and its
   [History](statements.md#history-of-a-transaction).
3. User makes, edits, splits, or deletes a record of it, or changes its amount.
4. A transaction that leaves its tab opens the first row left, and a toast says where it went, with Open, with Undo
   after Approve, or with [Make a rule](classification-rules.md#rule-from-a-record) after New record of the whole
   amount.

**Rules.**

- [ ] Approved and Ignored show the transaction whose status changed last first.
- [ ] The table has the columns, the search, and the filters of Transactions, without Status; a row has no actions.
- [ ] Pending also has the columns Proposal and Level and the filters Proposal and Level of the
      [proposal](classification-rules.md#proposal); `Several matches` is in the color of an error, and Choice in the
      color of Suggestion.
- [ ] Approved and Ignored also have the column Approval, Manual or Automatic, with a pencil for an edited record.
- [ ] Approve and Ignore are offered for the selection on Pending, without a count, Undo on Approved, and Restore on
      Ignored; Approve
      follows [Approve for a selection](classification-rules.md#approve).
- [ ] Approved and Ignored have the filters Approval and Rule, and the details of a transaction name its last approval: the
      time, the source, and the rules. The toast of Approve has Undo of that approval.
- [ ] The details of a pending transaction with a proposal have the section Proposal under New record and Ignore,
      above Linked Records: `Proposal`, `Proposal · 3 options`, or `Proposal · Several matches`, with a card per
      match, in the order of the matches, with its result, its level, the lines of the conditions of its rules, the
      names of its rules, Approve, and Edit (none for Ignore). Edit opens New record with the values of the match.
- [ ] A match with a target also has the card of the other transaction: its account, its date, its amount, and its
      description, with an arrow that opens it. It has no Edit: New record makes the same by hand. A refusal of its
      Approve is shown as the service gives it: `Approve the operation first`.
- [ ] A match of a [review](classification-rules.md#vacations) has no Edit, as it makes no new record. New record and
      Ignore are disabled while the review is open; Undo approval undoes the last approval.
- [ ] A review of the [bank](classification-rules.md#changes-of-the-bank) shows `Changed by the bank` above the matches,
      with the time of the last import that wrote the transaction and a line per field it wrote:
      `Description: SILPO => UBER`. No match has Edit, and Keep as is has the line `Keep as is`. A transaction of several
      records shows only the reason, and keeps New record.
- [ ] A linked record is one card: its kind with an arrow that opens it, the label and the amount on one line, and
      the description under them, two lines at most, with Edit, Split for an expense, an income, or a tax that is not a
      linked refund, and Delete.
- [ ] The details of a transaction end with its [History](statements.md#history-of-a-transaction), on Pending,
      Approved, and Ignored; it loads with the other sections and again after every write of the page.
- [ ] A transaction that stays on its tab keeps its details open, with what is left of its amount.
- [ ] The details close when the tab is left empty.
- [ ] An approval that also approved the other side or the target says how many: `2 transactions approved`.
- [ ] The toasts read `Transaction approved`, `Transaction ignored`, `Transaction restored`,
      `Record changed: transaction moved to Pending`, and `Record deleted: transaction moved to Pending`.
- [ ] The details of a linked record show its transaction, with Open transaction, which shows it on Reconciliation
      on the tab of its status.
