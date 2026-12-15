# Plan: Record Split

Status: Approved (2026-12-15)

## Reference

[design-2026-12-15-11-30-record-split.md](../design/design-2026-12-15-11-30-record-split.md)

Built at the same time as Bank Changes, on its own branch; the one merged second brings `main` in.

## Behaviors to test

Owner: `tests/unit/transaction-links/transaction-links.split.test.ts` (new).

1. `split of an expense makes a part of the same transaction with its category and description, takes its amount off the expense, and the transaction stays approved`
2. `split of an income and of a tax gives the part their category, or their type and base, which the values sent may change`
3. `a part of the whole amount or more fails with Must be less than, and one of 0 or below fails with Must be greater than 0, and nothing is written`
4. `a part of a part splits it again, and the three add up to the transaction`
5. `the record split keeps its refunds and its fees, and the part is linked to nothing`
6. `a linked refund, a record without a transaction, and a record of another table cannot be split`
7. `the date, the currency, and the account of the part follow the transaction`
8. `a refusal of the table for the part writes neither the part nor the new amount`

Owner: `tests/unit/approvals/approvals.edited.test.ts`.

9. `a split of a record an approval made makes it edited, and undo of a selection leaves it and its part`
10. `undo approval of one transaction deletes the record the approval made and leaves the part, and the transaction is pending`

Owner: `tests/unit/transaction-history/transaction-history.test.ts`.

11. `a part split off is Created, Manual, at the time of the split, and the record split made by an approval is Edited`

Owner: `tests/component/pages/ReconciliationPage.test.tsx`.

12. `Linked Records has Split for an expense, an income, and a tax, and none for a linked refund and for other tables`
13. `Split opens the dialog of the table titled Split Expense with the values of the record, its description, the amount empty, and the locked fields disabled`
14. `Split sends the values of the part, keeps the details open with both records, and shows the refusal on the amount`

Owners: `tests/component/pages/ExpensesPage.test.tsx`, `IncomesPage.test.tsx`, `TaxesPage.test.tsx`.

15. `the details of an expense made of a transaction have Split, which splits a part off it; one typed by hand and a linked refund have none`
16. `the details of an income made of a transaction have Split, which opens Split Income and splits a part off it`
17. `the details of a tax made of a transaction have Split, which opens Split Tax with its type and splits a part off it`

`tests/unit/ipc/handlers.test.ts` lists the channel `transactionLinks:split`.

## Order

1. The service: the split of an expense, its refusals, and the other two tables (1 to 8).
2. Approvals and history (9 to 11).
3. The pages and the gallery (12 to 17).
4. The docs (`docs/transaction-links.md`, `docs/design/user-interface.md`, `electron/README.md`), the changelog, and
   the version, with the name `Record Split`.

## Out of scope

As in the design.
