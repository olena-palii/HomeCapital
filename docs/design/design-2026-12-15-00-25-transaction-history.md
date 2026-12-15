# Design: Transaction History

Status: Approved (2026-12-15)

Built on Late Vacations (0.94.0), which gives a transaction a second approval: the answer about a vacation.

## Problem

The section History in the details of a transaction shows only the imports that wrote it, and only on Transactions. The
user wants to see there where its records came from too: when each was made and last edited, who approved it, and by
which rule, on Reconciliation as well.

## Examples

A charge approved by a rule with auto approval, then edited by the user:

```
HISTORY
Expense · Groceries                2026-12-16 10:05
Edited
Expense · Groceries                2026-12-14 18:10
Created · Automatic · Rule: Groceries
mono.csv                           2026-12-14 18:04
Created
```

A receipt of 50.00 done by hand in two parts, so each line has its amount:

```
HISTORY
Expense · Pharmacy · 20.00         2026-12-15 20:34
Created · Manual
Expense · Groceries · 30.00        2026-12-15 20:30
Created · Manual
mono.csv                           2026-12-14 18:04
Created
```

An approved expense answered Vacation after the vacation was added:

```
HISTORY
Expense · Vacation                 2026-12-20 09:12
Approved · Manual · Rule: Built-in: Vacations
Expense · Vacation                 2026-12-14 18:10
Created · Automatic · Rule: Groceries
mono.csv                           2026-12-14 18:04
Created
```

An ignored transaction:

```
HISTORY
Transaction                        2026-12-14 18:10
Ignored · Automatic · Rule: Own cards
mono.csv                           2026-12-14 18:04
Created
```

## Behavior

Nothing new is stored: the history is worked out from what the database has when the details open.

| Entry                                                | When there is one                                                 | Time                |
| ---------------------------------------------------- | ----------------------------------------------------------------- | ------------------- |
| an import: Created, Updated, or Changed              | each import that wrote the transaction, with the fields, as today | the import          |
| a record: Created, Manual or Automatic, rules        | each record the transaction has now, a side of a transfer too     | the record was made |
| a record: Approved, Manual or Automatic, rules       | the answer about a vacation, while it holds                       | the answer          |
| a record: Edited                                     | a record whose last approval has the mark Edited                  | its last write      |
| the transaction: Ignored, Manual or Automatic, rules | while it is ignored                                               | it was ignored      |

- A record made by New record is Manual, with no rule; so is Ignore by hand.
- A record is named as it is now, such as by its present category, in every entry.
- The amount is shown when the transaction has several records, as its table stores it.
- A record made by New record has no entry Edited: its last write may be that of an import that changed the
  transaction, and nothing tells the two apart.
- Newest first. Of one second: Edited, Approved, Created, Ignored, then the imports, as an import makes the transaction
  before a rule approves it.
- An undo, a restore, and a deleted record leave no entry, and those of what they removed go.

## Public interface

New `TransactionHistoryService`, IPC `transactionHistory`:

```ts
of(transactionId: number): TransactionHistoryEntry[]; // newest first; empty for an unknown transaction

type TransactionHistoryEntry =
  | ({ kind: 'import'; at: number } & ImportHistoryEntry)
  | {
      kind: 'record';
      at: number;
      operation: 'created' | 'approved' | 'edited';
      record: { table: LinkTable; id: number; label: string; original_amount: number };
      /** None for `edited`. */
      source: ApprovalSource | null;
      /** The names the rules had. */
      rules: string[];
    }
  | { kind: 'ignored'; at: number; source: ApprovalSource; rules: string[] };
```

`ImportHistoryEntry` is the entry of `transactions.history` of today. That method stays in the service, and leaves the
IPC contract, as the pages call the new one.

`ApprovalService.standingOf(transactionId)`, not listed in `methods`: every approval of the transaction that still
holds, with its time, source, rules, record, action, and mark Edited. `of` reads the last of them.

## Data model

None, and no migration.

## Module shape

- `electron/services/transaction-history.ts`: the service, over `TransactionService`, `TransactionLinkService`, and
  `ApprovalService`. It only reads.
- `electron/services/approvals.ts`: `standingOf`.
- `electron/services/transaction-links.ts`: a linked record of `records` gets `created_at` and `updated_at`.
- `electron/services/services.ts`, `electron/ipc/contract.ts`.
- `src/pages/transactions/history.ts`: the entries as the section shows them, moved from `TransactionsPage.tsx`, for
  both pages.
- `src/components/data/DetailsPanel.tsx`: History stands after the page's own sections.
- `src/pages/ReconciliationPage.tsx`, `src/pages/TransactionsPage.tsx`, and the gallery.

No new domain.

## User interface

- **Transactions** and **Reconciliation**, on Pending, Approved, and Ignored: the same History, the last section of the
  details, after Proposal and Linked Records.
- An entry keeps its look: the title and the time, under them the operation, then the fields an import wrote. A long
  title is cut, and the operation wraps.
- Several rules are `Rules: Groceries, SILPO`.
- The values Approved, Approval, and Rule at the top of the details of Reconciliation stay.
- On Reconciliation the history loads with the other sections, so the details still change in one step, and again after
  every write of the page.

## Performance

Only the details read the history, for one transaction; the lists and the counts of the tabs do not. The test that
opens the details of one transaction among 50,000 reads the history too, within its limit of 500 ms.

## Boundaries

- `transaction_records` stays the only place that knows the records of a transaction, and `ApprovalService` the only one
  that reads approvals.
- The service returns values; the page makes the texts.

## Out of scope

- Undo, Restore, and deleted records in the history, and what was edited in a record: they are not stored.
- The history as columns of a list, and in an exported file.
- Links of the entries to the statement or to the record: the sections above have them.
