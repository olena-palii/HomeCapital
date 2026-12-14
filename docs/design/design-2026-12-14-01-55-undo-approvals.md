# Design: Undo Approvals

Status: Approved (2026-12-14)

## Problem

A wrong rule and Approve for a selection can make hundreds of wrong records. They have to be found and deleted on the
pages of several tables, because nothing says which records Approve made. This release remembers what each Approve did
and lets the user undo one transaction, a whole approval, or everything one rule gave.

## Terms

| Term            | Meaning                                                                                       |
| --------------- | --------------------------------------------------------------------------------------------- |
| Approval        | one click on Approve: of one match, or of a selection                                         |
| Approval item   | what an approval did with one transaction: the record it made, or Ignore                      |
| Changed record  | a record written again after its approval                                                     |
| Linked approval | the approval item of a record linked to another one: a refund, a fee, or a side of a transfer |

## How it works

Approve of a selection makes 312 records by the rule `Shops`. The user sees that the rule is wrong and chooses **Undo**
in the toast `312 approved.`: the dialog says `Deletes 312 expenses.`, and all 312 transactions are Pending again.

Or the user notices it later, after correcting the category of 5 of them:

1. The user opens the tab Approved and picks this approval in the filter Approval.
2. The user selects all rows and chooses **Undo**.
3. The dialog says `Deletes 307 expenses.` and `5 transactions with changed records stay.`
4. 307 transactions are Pending again, with the proposals the rules give now. 5 stay Approved.

The rules are not changed by an undo: a wrong rule proposes the same again until the user corrects or disables it.

### What Approve writes and what undo does

| Approve of                          | Writes                                           | Undo                                                                   |
| ----------------------------------- | ------------------------------------------------ | ---------------------------------------------------------------------- |
| a result of a table                 | a record                                         | deletes the record                                                     |
| a transfer, the other side pending  | a transfer of two sides, an item for each        | deletes the transfer, both transactions are Pending                    |
| a transfer, the other side approved | a side added to the transfer, an item            | removes the side; the other side too when Approve made it              |
| a refund                            | an expense below zero, linked to the purchase    | deletes the refund, the purchase stays                                 |
| a commission or a tax               | a fee linked to its operation                    | deletes the fee, the operation stays                                   |
| a match whose target is pending     | the record of the target first, an item for each | of the target: both; of the transaction: only its own                  |
| a new stock or crypto currency      | the record and the stock or the crypto currency  | deletes the record; the stock or the crypto currency stays on its list |
| Ignore                              | the time of the ignore                           | restores the transaction; Restore on the tab Ignored does it too       |

### Links

Undo of a record also undoes the refunds and the fees linked to it now, and the other side of its transfer, when
Approve made them. The links are read from the records at the time of the undo: a refund the user linked to another
purchase is left alone. A refund, a fee, or a side made by hand stays, linked to nothing.

### Changed records

A record is changed when it was written after its approval: by an edit, a bulk update, a link or a merge made by hand,
or a later import that changed its transaction. Writes of Approve itself do not count, nor do new rates.

- Undo of a selection leaves a changed record, and with it every record it would undo together with it: a corrected
  refund keeps its purchase too.
- Undo of one transaction, from its details, also deletes a changed record. The dialog says so.

### Other cases

| Case                                                           | Result                                                     |
| -------------------------------------------------------------- | ---------------------------------------------------------- |
| the record was deleted by hand                                 | nothing to undo: its item no longer counts                 |
| the record was deleted and made again with New record          | it is made by hand: Undo does not touch it                 |
| the transaction was restored, then ignored by hand             | the item of the approval no longer counts                  |
| the amount was changed and a second record was added           | Undo from the details deletes only the record Approve made |
| the transaction was deleted, or its import undone              | its item goes with it                                      |
| the selection has transactions whose records were made by hand | they stay, and are counted                                 |
| records approved before this release                           | count as made by hand                                      |

## Public interface

`ApprovalService` (in `electron/services/approvals.ts`):

- `undoCounts(selection, options?): UndoApprovalCounts`: what `undo` would do. Writes nothing.
- `undo(selection, options?): Result<UndoApprovalCounts>`: undoes the approvals of the selected transactions in one
  database transaction, written whole or not at all. `options.changed` also deletes changed records.
- `of(transactionId): TransactionApproval | null`: the approval item of a transaction that counts, for its details.
- `choices(): ApprovalChoice[]`: the approvals of a selection that still have an item that counts, newest first.
- `ruleChoices(): { id: number; name: string }[]`: the rules with an item that counts, A to Z.

Not listed in `methods`: `record(...)`, which `ProposalService` calls, and `removeAll()`.

```ts
type UndoApprovalCounts = {
  undone: number; // transactions that are Pending again, the linked ones too
  restored: number; // of them, those Approve ignored
  linked: number; // of them, those outside the selection
  changed: number; // changed records deleted
  kept: number; // transactions that stay because a record was changed
  manual: number; // selected transactions with no approval item
  records: Relation[]; // records deleted, per table
};
type TransactionApproval = { approval_id: number; approved_at: number; rules: string[]; changed: boolean };
type ApprovalChoice = { id: number; approved_at: number; count: number };
```

`selection` is that of `TransactionService.ignore`: ids, or the filters of the list with `excludeIds`.

Changes to other services:

- `ProposalService.approve` and `batchApprove` also answer `approval_id`, none when nothing was done.
- `TransactionService.list`, `statusCounts`, and every selection take the filters `approval_id` and
  `approval_rule_id`.
- `TransactionLinkService` gets `deleteRecord(row)`, the delete it already does for a deleted transaction.

## Data model

`approvals`, one row per click:

| column     | type    | notes                                    |
| ---------- | ------- | ---------------------------------------- |
| created_at | integer | the time of the approval                 |
| batch      | integer | boolean: made by Approve for a selection |

`approval_items`, one row per transaction:

| column         | type    | notes                                                                                                  |
| -------------- | ------- | ------------------------------------------------------------------------------------------------------ |
| approval_id    | integer | to `approvals`, cascade, indexed                                                                       |
| transaction_id | integer | to `transactions`, cascade, unique: a new approval takes the place of an old one                       |
| record_key     | integer | the `id` of the record in `transaction_records`; null for Ignore                                       |
| rules          | text    | JSON, not null: the id and the name of each rule of the match                                          |
| written_at     | integer | `updated_at` of the record, or `ignored_at`, as the approval left it: another one later means a change |

- `record_key` is unique across the tables, is never used again, and stays the same when a side moves to another
  transfer by a merge or a split.
- An item counts while its record exists, or, for Ignore, while `ignored_at` is still `written_at`. This is worked out on every read; nothing has to clean up after a record deleted by hand.
- The name of a rule is kept, so an approval by a deleted rule is still found.
- The view `transaction_records` gets the column `updated_at`; of a side, the later one of the side and its transfer.
- An approval that adds a side to a transfer sets `written_at` of the item of the other side again, unless that side
  was changed before.

The delete of a record looks for what points at it, so these columns get an index of their filled values, and an undo
of thousands of records does not read whole tables for each:

- `refund_of_id` of `expenses`;
- `income_id`, `transfer_id`, `investment_id`, `crypto_investment_id`, and `dividend_id` of `commissions` and of `taxes`.

One migration: the two tables, the view `transaction_records` made again, and the indexes.

Export All Data writes no approvals. Remove All Data deletes them. A backup holds them, as the whole database.

## Interface

**Tab Approved**

- The table takes a selection, with **Undo** (secondary, `Undo2`) in the selection bar.
- New filters **Approval** (`2027-03-10 15:20 · 312`, the approvals of a selection, newest first) and **Rule**.
- The year of the header applies as to every filter: an approval over several years is undone whole under All years.

**Tab Ignored** has the same two filters. The transactions it shows go back with **Restore**.

**Details** of a transaction with an approval: the values `Approved` (`2027-03-10 15:20`) and `Rule` (`Shops`), and the
button **Undo approval**.

**Toast** after Approve, of one match or for a selection: **Undo**, in place of **Open**, opens the dialog for the whole
approval, also when it only ignored transactions.

**Dialog** before every undo:

```
Undo 362 approvals?
Deletes 2 commissions and 307 expenses.
Restores 53 ignored transactions.
Also undoes 2 linked transactions.
5 transactions with changed records stay.
3 transactions with records made by hand stay.
                                   [Cancel]  [Undo]
```

A line of nothing is left out. Undo of one transaction with a changed record says
`A record was changed after the approval. The changes are lost.`

**Toast** after: `309 approvals undone. 5 left.`, or `Approval undone` for one, with **Open** to Pending.

## Module shape

- `electron/services/approvals.ts`: `ApprovalService`, a new module in the group of the rules.
- `electron/db/schema/approvals.ts`: the two tables. `electron/db/schema/transactionRecords.ts`: `updated_at`.
- `electron/services/proposals.ts`: tells `ApprovalService` what an approval made.
- `electron/services/transaction-links.ts`: the delete of one record, and the records linked to a record, read through
  `RefundService` and `FeeService`.
- `electron/services/transactions.ts`: the two filters, whose ids `ApprovalService` sets, as `setProposalKinds`.
- `electron/services/data-transfer.ts`, `electron/services/services.ts`, `electron/ipc/contract.ts`.
- `src/pages/ReconciliationPage.tsx`: the selection, the filters, the details, the dialog, and the toasts.

## Architecture map

`docs/architecture/grand-capital.c4`: the description of the box of the rules names `approvals`. It already depends on
the links and on the transactions, so no arrow is added.

## Boundaries

- `ApprovalService` is the only writer of the two tables. It deletes records only through `TransactionLinkService`,
  which calls the service of each table.
- Records hold nothing of their approval: `transaction_id` stays the one link of a record to its transaction.
- What an item did is read from the tables of approvals, what is linked to what from the records. Neither is copied.
- Undo writes no candidate and no rule: the proposals come back from the stored candidates.

## Not in this release

Approval without asking, a rule made from an approval, transactions changed by the bank, changes of transfer matching.
