# Plan: Undo Approvals

Status: Approved (2026-12-14)

## Reference

[design-2026-12-14-01-55-undo-approvals.md](../design/design-2026-12-14-01-55-undo-approvals.md)

One migration. Each part is its own commit and leaves the app working. The version is the next one at the release.

## Behaviors to test

Tests go through the services of `createServices`, with invented accounts, rules, and amounts.

### 1. An approval is remembered and undone

Owner: `tests/unit/approvals/approvals.undo.test.ts` (new).

1. `undo of an approved transaction deletes the record Approve made, and the transaction is pending with its proposal again`
2. `undo of a selection undoes every approved transaction of it, by ids and by the filters of the list without the excluded ones`
3. `undo leaves a record made by New record, and counts its transaction as made by hand`
4. `undo leaves a record made by hand after the record of the approval was deleted`
5. `a transaction approved again after an undo is undone again`
6. `undo of a transaction whose amount was split by hand deletes only the record of the approval`
7. `undo of a trade leaves the stock Approve added`
8. `undoCounts answers what undo then does, and writes nothing`
9. `an undo that a table refuses changes nothing and answers the reason`

### 2. Linked approvals

Owner: `tests/unit/approvals/approvals.linked.test.ts` (new).

10. `undo of one side of a transfer makes both transactions pending when Approve made both sides`
11. `undo of a side added to a transfer approved earlier undoes the earlier approval too`
12. `undo of a side leaves the other side as a transfer of one side when it was made by hand`
13. `undo of a purchase undoes the refund Approve linked to it, and undo of the refund leaves the purchase`
14. `undo of an operation undoes its commission and its tax, and undo of the commission leaves the operation`
15. `a refund linked by hand to another purchase stays when its first purchase is undone`
16. `a refund made by hand stays, linked to nothing, when its purchase is undone`
17. `a selection with both a purchase and its refund counts each once`

Owner: `tests/unit/approvals/approvals.undo.test.ts`.

43. `undo of an approval deletes its records and restores what it ignored, and leaves what was ignored by hand or by another approval`

### 3. Changed records

Owner: `tests/unit/approvals/approvals.changed.test.ts` (new). The clock moves between the approval and the change.

18. `undo of a selection leaves a record edited after its approval, and counts it as kept`
19. `undo with changed records deletes an edited record too, and counts it`
20. `an edited refund keeps its purchase in an undo of a selection`
21. `a bulk update, a link made by hand, and an import that changed the transaction make a record changed`
22. `a record Approve itself linked or merged is not changed, also one approved earlier that got its other side`
23. `new rates do not make a record changed`

### 4. Finding approvals

Owner: `tests/unit/approvals/approvals.list.test.ts` (new).

24. `the approvals of a selection are listed newest first with the number of their transactions, without approvals of one match`
25. `the rules of the approvals are listed A to Z, a deleted rule by its name of then`
26. `an approval undone whole is not listed, nor one whose records were deleted by hand`
27. `the filters Approval and Rule keep the transactions of the approval and of the rule, in the list and in the counts of the tabs`
28. `an ignored transaction is found by its approval until it is restored, and not after it is ignored again by hand`
29. `the approval of a transaction names its time, its rules, and whether its record was changed`
30. `the undo of an import takes the approvals of its transactions with it`

Owner: `tests/unit/proposals/proposals.approve.test.ts`.

31. `Approve and Batch Approve answer the approval they made, and none when nothing was approved or ignored`

Owner: `tests/unit/data-transfer/data-transfer.test.ts`.

32. `Remove All Data leaves no approvals`

### 5. Page Reconciliation

Owner: `tests/component/pages/ReconciliationPage.test.tsx`.

33. `Approved offers Undo for the selection; the dialog names what is deleted, the linked transactions, and what stays, and Cancel sends nothing`
34. `Undo of the selection sends the selection, and the toast says 309 approvals undone. 5 left., with Open to Pending`
35. `the details of an approved transaction show its rule and time, and Undo approval asks and sends it with changed records`
36. `the dialog of one transaction warns that the record was changed`
37. `the details of a transaction without an approval have no Undo approval`
38. `Approved and Ignored have the filters Approval and Rule, and Pending does not`
39. `Undo of the toast of Approve for a selection asks, names what is deleted and restored, and undoes that approval`
40. `Undo of the toast of Approve in the details asks and undoes that approval, also of an Ignore`

The test `the table has no actions on a row; Ignore is offered for the selection on Pending and Restore on Ignored` also
expects Undo on Approved.

### 6. End to end

Owner: `tests/e2e/app.spec.ts`.

41. `Approve for a selection, then Undo of its approval, makes the transactions pending and leaves no records`

### 7. Speed

Owner: `tests/performance/reconciliation.large.test.ts`.

42. `undo of 2,000 approvals with links stays within its limit`: the limit is set after the first measurement and told
    in the report; the reads of linked records are made for the whole selection, not per record.

### 8. Migration, docs, gallery, and version

- One migration: `approvals`, `approval_items`, and `transaction_records` with `updated_at`, with the views that read it
  made again. It is run by hand on a development database of invented data, and the statuses and the proposals are
  compared before and after. No test keeps it.
- `docs/transaction-links.md`: a capability **Undo of an approval**, and the rules of the tab Approved.
- `docs/classification-rules.md`: what Approve remembers.
- `docs/design/user-interface.md`, 5.22: the selection, the filters, the details, the dialog, and the toasts.
- `electron/README.md`: the module, and the rules of the section Boundaries of the design.
- `docs/architecture/grand-capital.c4`: the description of the box of the rules.
- `CHANGELOG.md` and `package.json`: Undo Approvals.

Checks: typecheck, lint, all unit and component tests, `npm run test:seed`, the build, the hidden e2e, and the
performance test of part 7. Full checks run only while no other session runs its own.

## Out of scope

- Approval without asking, and a rule made from an approval.
- Transactions changed by the bank, and changes of transfer matching.
- Undo of records approved before this release.
- Deletion of the stocks and the crypto currencies Approve added.
