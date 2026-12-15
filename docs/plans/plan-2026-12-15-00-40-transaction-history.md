# Plan: Transaction History

Status: Approved (2026-12-15)

## Reference

[design-2026-12-15-00-25-transaction-history.md](../design/design-2026-12-15-00-25-transaction-history.md)

Built after Late Vacations is merged: the branch is first brought up to `main`, and the design and this plan are
checked against its code.

## Behaviors to test

Owner: `tests/unit/transaction-history/transaction-history.test.ts` (new).

1. `a transaction made by an import and approved by a rule with auto approval has its record, Automatic with the rule, above the import`
2. `Approve of the user makes the entry of the record Manual with the rule, and New record Manual without one`
3. `each record of a transaction done by parts has its own entry with its amount, the last one made first`
4. `a side of a transfer is an entry of its own transaction, also after a merge`
5. `a record made by Approve and edited by the user has the entry Edited at the time of its last write, and is named as it is now`
6. `a record that followed its transaction changed by an import, and one made by New record and edited, have no entry Edited`
7. `an answer about a vacation is an entry Approved of the same record, above the one that made it, and goes with its undo`
8. `an ignored transaction has the entry Ignored, Automatic with its rule, or Manual when ignored by hand, and none after Restore`
9. `an undo of the approval leaves only the imports`
10. `the imports that updated or changed the transaction stand by their time among the records, with their fields`
11. `entries of one second stand as Edited, Approved, Created, Ignored, then the imports`
12. `a pending transaction with a part done has the entry of that part, and an unknown transaction has no entries`

Owner: `tests/component/data/DetailsPanel.test.tsx`.

13. `History is the last section, after those of the page`

Owner: `tests/component/pages/TransactionsPage.test.tsx`.

14. `the history names a record by its kind and label, with Created, Manual or Automatic, and its rules, and with its amount only when there are several`
15. The two tests of the history there now read the new channel.

Owner: `tests/component/pages/ReconciliationPage.test.tsx`.

16. `the details show the history on Pending, Approved, and Ignored`; the test that says there is none changes with it
17. `the history loads again after a write of the page`
18. `moving to another transaction keeps the details whole until its history loads`, as one more section of the test there now

Owner: `tests/performance/reconciliation.large.test.ts`.

19. `opens the details of one transaction with its linked records` reads the history too, with its limit of 500 ms.

The channel `transactions:history` becomes `transactionHistory:of` in `tests/unit/ipc/handlers.test.ts`, where it is
listed. The tests of `transactions.history` in the services stay.

## Order

1. The service with the imports, the records, and their approvals (1 to 4, 10, 12).
2. Edited, the answer about a vacation, Ignored, and the undo (5 to 9, 11).
3. The section, the two pages, and the gallery (13 to 18).
4. Performance (19), the docs (`docs/statements.md`, `docs/transactions.md`, `docs/transaction-links.md`,
   `docs/design/user-interface.md`, `electron/README.md`), the changelog, and the version, with the name
   `Transaction History`.

## Out of scope

As in the design.
