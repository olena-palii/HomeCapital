# Design: Approve a Shared Proposal

Status: Approved (2026-12-14)

## Problem

Approve for a selection takes only Sure proposals. A Suggestion or a Choice has to be opened and approved one by one,
even when the same answer fits fifty transactions. This release approves a selection with one proposal that all of its
transactions share.

## Terms

| Term            | Meaning                                                                                        |
| --------------- | ---------------------------------------------------------------------------------------------- |
| Match           | one result the rules propose for a transaction, as today                                       |
| Shared proposal | a match without a target that every selected transaction has, whatever its level and its rules |

## How it works

The user selects three transactions on Pending:

| Transaction       | Matches                                                     |
| ----------------- | ----------------------------------------------------------- |
| SILPO, 2027-07-03 | Expense · Vacation, Expense · Groceries                     |
| Cafe, 2027-07-05  | Expense · Vacation, Expense · Restaurants                   |
| Shop, 2027-07-06  | Expense · Vacation, Expense · Groceries, Expense · Pharmacy |

**Approve** of the selection bar opens a menu:

```
[ Approve v ]  [ Ignore ]
+-------------------------+
| Sure proposals          |
| Expense · Vacation      |
+-------------------------+
```

`Expense · Vacation` makes three expenses of Vacation. The toast says `3 approved.` with **Undo**, which undoes all
three as one approval.

### What is shared

| Selection                                              | Menu besides `Sure proposals`           |
| ------------------------------------------------------ | --------------------------------------- |
| every transaction has Vacation                         | Expense · Vacation                      |
| every transaction has Vacation and Groceries           | Expense · Groceries, Expense · Vacation |
| 58 of 60 have Vacation                                 | nothing                                 |
| one is Unmatched, or pending with a record             | nothing                                 |
| one is Sure Groceries, the others are a Choice with it | Expense · Groceries                     |
| every transaction has Ignore                           | Ignore                                  |
| every transaction is a transfer to the same account    | nothing: each has a target of its own   |

- Two matches are the same when their action, their table, and their values are equal. The rules that give them may
  differ.
- A match with a target (a transfer with its other side, a refund, a commission, or a tax linked to its operation) is
  never shared.
- Shared proposals are listed by their label, A to Z.

### What Approve does

- It approves each transaction as Approve of that match in its details does, in the order of the date, the time, and
  the id.
- A refusal of a table stops no other: `58 approved. 2 failed.` The refused ones stay on Pending.
- A transaction that no longer has the match when Approve runs is left: `58 approved. 2 left for review.`
- It is one approval of a selection, with the rules of the match of each transaction: the filters Approval and Rule
  and Undo work as for any other.

## Public interface

`ProposalService` (in `electron/services/proposals.ts`):

- `shared(selection: ProposalSelection): SharedProposal[]`: the matches without a target that every selected
  transaction has, by label. Empty for an empty selection. Writes nothing.
- `batchApprove(selection: ProposalSelection, key?: string): Result<BatchApproveResult>`: without `key` as today; with
  it, approves the match of this key of every selected transaction, whatever its level. A transaction without the
  match counts in `left`. A key of a match with a target approves nothing: every transaction counts in `left`.

```ts
/** A match every selected transaction has. */
type SharedProposal = { key: string; label: string };
```

`BatchApproveResult` does not change.

## Data model

No change and no migration. The matches are read from the stored `proposal_options`, where `key` is already equal for
equal results and `target_id` says whether a match has a target.

## Module shape

- `electron/services/proposals.ts`: `shared`, and `key` in `batchApprove`. The loop of `batchApprove` that approves,
  counts, and records the approval is used for both.
- `electron/ipc/contract.ts`: `shared` in `proposals`.
- `src/components/base/ActionMenu.tsx`: `onOpen`, called when the menu opens, so the page can load its items.
- `src/pages/ReconciliationPage.tsx`: the menu of **Approve**.

## The page

- **Approve** of the selection bar becomes a menu button (success, `CircleCheck`, `ChevronDown`). Approve of a match in
  the details does not change.
- `Sure proposals` is always the first item and does what Approve of a selection does today.
- The shared proposals are read when the menu opens, not at every change of the selection. Until they arrive the menu
  shows `Sure proposals` only.
- The menu is disabled while a write of the page runs, as the button is today.
- A long list of shared proposals scrolls inside the menu.
- The toast, the details that stay open, and Undo are those of Approve for a selection.

## Performance

A trial on 10,000 pending transactions with 300 rules:

| Selection                  | Ids   | Matches read | Grouped |
| -------------------------- | ----- | ------------ | ------- |
| all 10,000, by the filters | 31 ms | 4 ms         | 1 ms    |
| 25 found by a search       | 40 ms | under 1 ms   | 0 ms    |

Limit for `shared`: 200 ms for 10,000 selected transactions.

Approve with a key writes the same records as Approve of Sure proposals, so it takes as long: about 2.4 s for 500
transactions and 16 to 18 s for 4,000. This release does not make it faster.

## Architecture map

None.

## Boundaries

- Candidates and options are written only by `ProposalService` and `ProposalOptions`: this release only reads them.
- Records are made only through `TransactionLinkService`, and an approval is remembered only through
  `ApprovalService`.
- The page works nothing out of the matches: what is shared is decided by the service.

## Documents to change

- `docs/classification-rules.md`: Approve for a selection.
- `docs/design/user-interface.md`: the selection bar of Reconciliation.
