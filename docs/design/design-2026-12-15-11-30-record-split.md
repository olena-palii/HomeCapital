# Design: Record Split

Status: Approved (2026-12-15)

## Problem

A purchase of several kinds, approved as one expense, can be split today only by editing the amount of the expense,
which puts the transaction on Pending, and adding the rest by New record. The user wants to split a part off an
expense, an income, or a tax right from the details on Reconciliation, while the transaction stays approved.

## Examples

SILPO, 50.00 UAH, approved automatically as `Expense · Groceries`. Split of the expense:

```
Split Expense                           Groceries · 50.00 UAH
  Amount        [ 15.00 ]
  Category      [ Pharmacy      v ]
  Description   [ SILPO          ]
  Date, Currency, Account follow the transaction.
                                [ Cancel ]  [ Split ]
```

| Amount of the part           | Result                                                              |
| ---------------------------- | ------------------------------------------------------------------- |
| 15.00                        | Groceries 35.00 and Pharmacy 15.00; the transaction stays Approved  |
| 50.00 or 60.00               | refused: `Must be less than 50.00`                                  |
| 0.00                         | refused: `Must be greater than 0`                                   |
| empty                        | refused, as the amount of any record: `Original amount is required` |
| 15.00, then 5.00 of Pharmacy | Groceries 35.00, Pharmacy 10.00, and a third part 5.00              |

## Behavior

- **Split** stands on the card of a record in Linked Records on Reconciliation, next to Edit and Delete, and in the
  details of a record on Expenses, Incomes, and Taxes, between Edit and Delete, for an expense, an income, and a tax
  made of a transaction that is not a linked refund. A linked refund follows its original, and has none; a record typed
  by hand has none either.
- It opens the dialog of Add record of the same table, titled `Split Expense`, `Split Income`, `Split Tax`: the values
  of the record, with its own description, and the amount empty. The values that follow the transaction are locked
  as in Add record. A tax keeps its type and base, an income its category, an expense its category: each may be
  changed.
- **Split** makes the part, a record of the same transaction and table, and takes its amount off the record split,
  in one database transaction: both or neither. The amount of the part is above 0 and below that of the record split,
  in its sign; another one fails on the amount with `Must be greater than 0` or `Must be less than 50.00`.
- The transaction keeps its status: what its records add up to does not change.
- The record split keeps everything else: its refunds, its fees, and what it is linked to. The part is linked to
  nothing.
- **Approvals.** The record split is written by the user: it is Edited when an approval made it, and the undo of a
  selection leaves it, with the part. The part is a record made by hand, Manual, never undone by an undo of an
  approval. Undo approval from the details deletes only the record the approval made; the part stays, and the
  transaction is Pending.
- **History.** The part is a record of its own: `Created · Manual` at the time of the split; the record split has
  `Edited` when an approval made it. Nothing tells that the part was split off.
- **Reviews.** A transaction of several records is not asked about by Vacations, and by a change of the bank only
  when its amount changed.

## Public interface

`TransactionLinkService.split(table, id, values): Result<{ id: number }>`, IPC `transactionLinks:split`:

- `table`: `expenses`, `incomes`, or `taxes`; `id`: the record split.
- `values`: the values of the part as the dialog sends them, with `original_amount` as its table stores it.
- Fails with the issues of the table for the part, with `Must be greater than 0` or `Must be less than {amount}` on
  `original_amount`, with `Record cannot be split` for a record of another table, and with
  `Record has no transaction` or `Refund follows its original` for a record that cannot be split.

## Data model

None, and no migration.

## Module shape

- `electron/services/transaction-links.ts`: `split`, through the services of the three tables, in one database
  transaction.
- `electron/ipc/contract.ts`.
- `src/pages/ReconciliationPage.tsx`: the dialog of a split, through `LinkedRecordDialog` with a mode `split`.
- `src/pages/transactions/LinkedRecordDialog.tsx`, `src/pages/transactions/LinkedRecords.tsx`, the gallery.
- `src/pages/data/records.tsx`: the action Split of the details of a record, through `LinkedRecordDialog` with the
  mode `split`, on Expenses, Incomes, and Taxes.

No new domain.

## Boundaries

- Records of transactions are made only through `TransactionLinkService`, which knows the tables.
- The approvals stay with `ApprovalService`; a split is a write of the user, so it does not run in `keeping`.
- The page Transactions keeps its records read only.

## Out of scope

- Join of parts, and a split into several parts at once.
- A split of a commission, a dividend, a transfer, or a trade.
- A mark in the history that a part was split off, and the amount before the split.
- Split on the page Transactions.
