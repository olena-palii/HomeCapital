# Design: Bank Changes

Status: Approved (2026-12-15)

## Problem

When an import changes a transaction that has records or is ignored, the records only follow its date, amount,
currency, and account. Nothing tells the user that the rules would now give another result, such as after the bank
changed its description, and a transaction of several records whose amount changed goes back to Pending without a
reason. The app must ask again when the result of the rules changed, and keep the user's records until they answer.

## Examples

Rules: SILPO makes `Expense · Groceries`, UBER makes `Expense · Transport`. An import changes a transaction:

| Before the import                            | The change                | After the import                                   |
| -------------------------------------------- | ------------------------- | -------------------------------------------------- |
| Approved, `Expense · Groceries` by SILPO     | description SILPO => UBER | Pending, Choice: `Expense · Transport`, Keep as is |
| Approved, `Expense · Groceries` by hand      | description SILPO => UBER | Pending, the same Choice                           |
| Ignored                                      | description => UBER       | Pending, Choice: `Expense · Transport`, Keep as is |
| Approved, `Expense · Groceries` by SILPO     | amount 10.00 => 12.00     | Approved, the expense takes 12.00, as today        |
| Approved, `Expense · Groceries` by hand      | description => Bolt       | Approved: no rule fits Bolt                        |
| Approved, Groceries 30.00 and Pharmacy 20.00 | amount 50.00 => 55.00     | Pending with the reason, the parts as they are     |

The answer for the first one:

| Action                        | Records                                                  | Undo of the answer                      |
| ----------------------------- | -------------------------------------------------------- | --------------------------------------- |
| Approve `Expense · Transport` | the expense Groceries goes, an expense Transport is made | Transport goes, Groceries is made again |
| Approve Keep as is            | nothing changes                                          | the question is back                    |

## Behavior

**What is asked about.** After every write of an import, or of the undo of an import, to a transaction, the app
compares the options of the rules before and after the write with what the transaction is. A review opens when all
of these hold:

- the transaction has one record, or is ignored;
- the write changed its options that count (as Pending would have them);
- they are not empty after the write;
- none of them is what it is now: Ignore for an ignored one; for a record, an option of the same table whose key
  names the same values (the category, the income category, the tax type and base, the commission type, the
  transfer type) and, for a linked option, the same target.

A record made by Approve or by New record alike: one the user made against the rule is not asked about while the
options stay as they were, also after Keep as is. One write after which an option is what the transaction is ends an
open review of the bank. A write of a rule never opens or ends one.

A transaction of several records whose amount an import changed so that the parts no longer add up shows the reason
too, with no Choice: the user edits the parts.

**While a review is open.** The transaction is on Pending, its records stay as they are everywhere else, and it
counts as approved as a target, as in a review of a vacation. The details show:

```
Changed by the bank                       2026-12-20 09:12
Description: SILPO => UBER
Proposal · 2 options
  Expense · Transport          [ Approve ]    Rule: UBER
  Expense · Groceries          [ Approve ]    Keep as is
```

The line `Changed by the bank` gives the time and the fields of the last import that wrote the transaction. The
options are those of the rules, then **Keep as is**, the current record (or Ignore) by no rule. New record and Ignore
are disabled, and Approve of Sure proposals and auto approval leave it. Approve of a shared proposal takes it with
others of the same option, but never Keep as is, which no other transaction shares.

A transaction with both reviews open, of the bank and of a vacation, has one Choice: the options of the rules, the
category of the vacation when none of them is it, then Keep as is. Any answer ends both: the category of the vacation
works as the answer of a review of a vacation, and only changes the category.

```
Changed by the bank
Proposal · 3 options
  Transfer to Privat card      [ Approve ]    Rule: Own cards
  Expense · Vacation           [ Approve ]    Built-in: Vacations
  Expense · Groceries          [ Approve ]    Keep as is
```

**The answer.**

- **Keep as is** changes nothing and ends the review.
- **An option of the rules** does what Undo approval of the transaction would do to its record, also for a record
  made by hand: the record goes, the refunds, the fees, and the other side of a transfer Approve linked to it go
  back to Pending, those made by hand stay without the link; an ignored transaction is restored. Then the option is
  approved, as on Pending.

Both are a manual approval, with its time and rules (none for Keep as is), and with Undo.

**Undo** of an answer of an option deletes what it made, as Undo of any approval, and makes the records it replaced
again, with their values, their approval, and its source; an ignored transaction is ignored again. The review is open
again while it holds. What went back to Pending with the old record stays there and gets its proposal again. Undo of
Keep as is opens the review again. Undo of a selection leaves an edited record as today.

**Import.** The result of an import counts them: `12 approved transactions moved to Pending: changed by the bank`.

## Public interface

`TransactionService.importStatement`: the result gets `reviewed: number`, the transactions whose review of the bank it
opened.

`ProposalService`:

- `of(id)`: of a transaction with an open review of the bank, the options of the rules, then the match Keep as is with
  `review: 'current'`; `bank: { at, changes }`, the last import that wrote it.
- `approve(id, key)`, `batchApprove(selection, key)`: answer it as above.

`TransactionService.list`: a row gets `review: 'vacation' | 'bank' | null` instead of `review: boolean`, `bank` when both are open; the reason of a
transaction of several records is `review: 'bank'` too.

`ApprovalService.undoCounts`, `undo`: `UndoApprovalCounts` gets `replaced: number`, the records made again.

## Data model

`transaction_reviews` gets `reason`: `vacation` (default) or `bank`, and its unique index becomes one on
`transaction_id` and `reason`. The view `open_reviews` keeps a review of a vacation while Vacations fits it, and a
review of the bank while its row exists.

`approval_items.action` gets `kept` and `replaced`, and `approval_items` gets `replaced`: JSON, the records the answer
deleted with their values and their approval items, and whether the transaction was ignored.

One migration, `0048_bank_changes`.

## Module shape

- `electron/services/proposals.ts`: opens and ends the reviews of the bank after a write of transactions, and
  answers them.
- `electron/services/approvals.ts`: the items `kept` and `replaced`, and their undo.
- `electron/services/transaction-links.ts`: makes a replaced record again.
- `electron/services/transactions.ts`: `reviewed` of the import, `review` of a row.
- `electron/db/schema/transactionReviews.ts`, `approvals.ts`, `proposalCandidates.ts`: the columns and the options of
  Keep as is.
- `src/pages/ReconciliationPage.tsx`, `src/pages/TransactionsPage.tsx` (the result of an import), the gallery.

No new domain.

## Performance

The limits of the performance tests stay. A new test covers an import that changes the descriptions of 2,000 approved
transactions, half of which get a review, and Approve of a shared proposal for them; its limits are set from the first
measurement.

## Boundaries

- The proposal is still worked out only in the views, and the reviews are written only by `ProposalService`.
- Records are deleted and made again only through `TransactionLinkService`, and approvals written only by
  `ApprovalService`.
- A transaction stays as the bank wrote it: the review never changes it.

## Out of scope

- Reviews after a change of a rule: the user changed it.
- Restoring links made by hand to a replaced record by its undo.
- A filter of Pending by the reason.
