# Plan: Approval Source

Status: Approved (2026-12-14)

## Reference

[design-2026-12-14-20-05-approval-source.md](../design/design-2026-12-14-20-05-approval-source.md)

## Behaviors to test

Owner: `tests/unit/approvals/approvals.source.test.ts` (new).

1. `Approve of one match and for a selection is manual`
2. `the approvals of an import by a rule with auto approval are automatic, the other side of a transfer and a fee too`
3. `the approvals at the save of a rule with auto approval are automatic`
4. `a transaction approved by New record, or ignored by hand, is manual, and a pending one has no source`
5. `an automatic approval undone and approved by the user is manual`
6. `an ignored transaction restored and ignored again by hand is manual`
7. `the filter Approval keeps the manual or the automatic ones, and both together keep all`
8. `the filter Approval date keeps the transactions approved or ignored within the days, both counted, with one end open too`
9. `the filters Approval, Approval date, and Rule join, in the list, in the counts of the tabs, and in an undo by filters`
10. `a listed row says whether its record was edited, for an automatic approval and for Approve, never for New record`

Owner: `tests/unit/approvals/approvals.changed.test.ts`, renamed `approvals.edited.test.ts`.

11. `a record that followed its transaction changed by an import is not edited, and undo of a selection takes it`
12. `a record edited before its transaction changed stays edited`
13. `the undo of an import that changed a transaction does not make its record edited`
14. The tests there now, with `edited` for `changed`; the case `an import that changed the transaction` becomes 11.

Owner: `tests/unit/approvals/approvals.list.test.ts`.

15. The tests of `choices()` go; those that check the filter `approval_id` and the rules stay.

Owner: `tests/component/pages/ReconciliationPage.test.tsx`.

16. `Approved and Ignored have the column Approval, with an icon for an edited record, and Pending does not`
17. `the details show Automatic with Edited, and Manual for a transaction without an approval`
18. `Approved and Ignored send the filters Approval, Approval date, and Rule, keep them between the two tabs, and Pending does not`
19. `the question of Undo says edited records`
20. The test of an approval that leaves the filter goes.

Owner: `tests/performance/reconciliation.large.test.ts`.

21. `lists the first page of Approved by each of the new filters`, its limit set from the first measurement.

`tests/unit/ipc/handlers.test.ts` loses the channel `approvals:choices`.

## Order

1. The migration, the source, and the rows and filters of the list (1 to 10).
2. Edited instead of changed, with the records that follow their transactions (11 to 14).
3. The list of approvals goes (15).
4. The page and the gallery (16 to 20).
5. Performance (21), the docs, the changelog, and the version.

## Out of scope

As in the design. Late Vacations is the next release, on its own branch.
