# Design: Approval Source

Status: Approved (2026-12-14)

## Problem

An automatic approval is stored exactly as Approve for a selection, so the user cannot tell which transactions the
rules approved without asking, whether a record still has the values its rule gave, and cannot find them to check.

## Examples

| What took the transaction out of Pending                           | Approval         |
| ------------------------------------------------------------------ | ---------------- |
| Approve of one match                                               | Manual           |
| Approve for a selection                                            | Manual           |
| New record, or Ignore                                              | Manual           |
| A rule with auto approval, at the end of an import                 | Automatic        |
| A rule with auto approval, at the save of the rule                 | Automatic        |
| The other side of a transfer, or a fee, approved together with one | as its operation |

| What happened to the record after its approval                         | Approval          |
| ---------------------------------------------------------------------- | ----------------- |
| Nothing                                                                | Automatic         |
| The user changed its category                                          | Automatic, Edited |
| A new import changed the amount of the transaction, the record follows | Automatic         |

## Behavior

- Every approval is Manual or Automatic. It is automatic when a rule with auto approval made it, at an import or at the
  save of the rule, also after the confirmation of Save.
- A transaction approved or ignored without an approval, by New record or Ignore, is Manual.
- A transaction approved automatically, undone, and approved by the user is Manual.
- Approvals stored before this release are all Manual, as nothing tells the automatic ones apart.
- A record the user wrote after its approval keeps its source and is marked **Edited**, for Automatic and for Approve by
  the user alike: by an edit, a bulk update, or a link, a merge, or a split made by hand; a merge and a split are an
  edit of both sides. A record that only follows a transaction, its own or the one of a record linked to it, is not
  edited: one changed by an import or by the undo of an import, or deleted. One edited before it stays edited.
- A record made by New record is never marked: no rule gave its values.
- Undo reads the same: the undo of a selection leaves an edited record, and undoes one that only followed its
  transaction.

## Public interface

`ApprovalService` (in `electron/services/approvals.ts`):

- `record(approved, source)`: `source` is `manual` or `auto`. `batch` goes.
- `of(transactionId)`: `TransactionApproval` gets `source`, and `changed` is named `edited`.
- `undoCounts`, `undo`: the option and the count `changed` are named `edited`.
- `choices()` and `ApprovalChoice` go, with their channel.

`TransactionService`:

- `list` takes two filters more. Both join the filter Rule, and work for a selection by filters, so Undo takes them.
  - `approval_source: ('manual' | 'auto')[]`: both together, or none, filter nothing.
  - `approval_date: { from?: string; to?: string }`, dates `YYYY-MM-DD`, both counted: the local day a transaction was
    approved or ignored on, its `status_at`. A pending transaction has none and is left out.
- A listed row gets `approval_source`: `manual` or `auto` of an approved or ignored transaction, null of a pending one;
  and `approval_edited`: whether its record was edited after the approval.
- The filter `approval_id` stays: Undo in a toast and of an import takes a whole approval by it.

## Data model

`approvals`:

| column | type | notes                                                                   |
| ------ | ---- | ----------------------------------------------------------------------- |
| source | TEXT | new; `manual` or `auto`; default `manual`                               |
| batch  |      | removed: only the list of approvals for the filter, which goes, read it |

Migration `0046_approval_source`.

## Module shape

- `electron/db/schema/enums.ts`, `electron/db/schema/approvals.ts`: the values and the columns.
- `electron/services/approvals.ts`: the source, the transactions of automatic approvals that hold, and `keeping` for
  several transactions.
- `electron/services/proposals.ts`: `approve` and `batchApprove` record `manual`; `approveAllowed`, behind the import and
  the save of a rule, records `auto`.
- `electron/services/transaction-links.ts`: the records that follow their transactions are written inside `keeping`,
  which `ApprovalService` sets.
- `electron/services/transactions.ts`: the filters and the values of a row, read from `ApprovalService` for the listed
  rows alone, as the proposal is.
- `src/pages/ReconciliationPage.tsx`, `src/pages/transactions/UndoApprovalDialog.tsx`, and the gallery.

No new domain.

## User interface

Approved and Ignored of Reconciliation get the column **Approval**, with an icon after the source of an edited record:

```
Date         Description        Amount     Approval
2027-03-10   SILPO         -120.00 UAH     Automatic
2027-03-10   Cafe           -64.00 UAH     Automatic ✎
2027-03-10   Pharmacy       -85.00 UAH     Manual
```

The icon is `Pencil` with the tooltip `The record was edited after the approval`. In the details the source is followed
by the badge **Edited**, with the same tooltip:

```
Approved              2027-03-10 15:20
Approval           Automatic  [Edited]
Rule                         Groceries
```

A transaction without an approval has only the line `Approval  Manual`.

The filters of the two tabs, kept between them:

| Filter        | Values                 |
| ------------- | ---------------------- |
| Approval      | All, Manual, Automatic |
| Approved From | A day, or empty        |
| Approved To   | A day, or empty        |
| Rule          | as before              |

Approved From and Approved To take the place of the list of approvals. The dialog of Undo says `edited` for `changed`:
`A record was edited after the approval. The edits are lost.`, `5 transactions with edited records stay.`

Pending and the page Transactions stay as they are.

## Performance

The limits of the performance tests stay. A new test covers the list of Approved with each of
the new filters.

## Architecture map

None.

## Boundaries

- `approvals` and `approval_items` are still written only by `ApprovalService`. Whether an approval still holds is worked
  out on every read, as for the filter Rule.

## Out of scope

- Whether an automatic approval came from an import or from the save of a rule.
- The source of approvals stored before this release.
- A sort by the column Approval, and a filter by Edited.
- What was edited: the values the approval gave are not stored.
