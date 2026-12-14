# Plan: Approve a Shared Proposal

Status: Approved (2026-12-14)

## Reference

[design-2026-12-14-10-16-approve-shared-proposal.md](../design/design-2026-12-14-10-16-approve-shared-proposal.md)

No migration. Each part is its own commit and leaves the app working. The version is the next one at the release.

## Behaviors to test

Tests go through the services of `createServices`, with invented accounts, rules, and amounts.

### 1. Approve with a key

Owner: `tests/unit/proposals/proposals.approve.test.ts`.

1. `batchApprove with a key approves that match of a Choice, of a Conflict, of a Suggestion, and of a Sure proposal, and answers one approval`
2. `batchApprove with a key leaves a transaction without the match, and counts it as left`
3. `batchApprove with the key of Ignore ignores the transactions, and counts them as ignored`
4. `batchApprove with a key counts a transaction a table refused as failed and approves the others`
5. `batchApprove with the key of a match with a target approves nothing, and counts every transaction as left`

Owner: `tests/unit/approvals/approvals.undo.test.ts`.

6. `undo of an approval with a key makes its transactions pending with the same matches again`

Owner: `tests/unit/approvals/approvals.list.test.ts`.

7. `an approval with a key names the rules of the match of each transaction, not the other rules of its proposal`

### 2. Shared proposals

Owner: `tests/unit/proposals/proposals.shared.test.ts` (new).

8. `a match every selected transaction has is shared, whatever its level and its rules, and one that a transaction lacks is not`
9. `several shared proposals are listed by their label, A to Z, Ignore included`
10. `a selection with an unmatched transaction, or with one pending with a record, shares nothing`
11. `a match with a target is not shared, also when every transaction has the same target`
12. `two results with the same label and other values are not one shared proposal`
13. `a match left out by a rule of a higher priority is not shared`
14. `a selection by the filters of the list, without the excluded ones, shares what the same ids share`
15. `an empty selection shares nothing`

### 3. The menu

Owner: `tests/component/base/ActionMenu.test.tsx`.

16. `onOpen is called each time the menu opens, and not when it closes`
17. `items that arrive while the menu is open are added to it`

### 4. Page Reconciliation

Owner: `tests/component/pages/ReconciliationPage.test.tsx`.

18. `Approve for the selection opens a menu with Sure proposals and the shared ones, read when it opens and not when the selection changes`
19. `a shared proposal sends the selection with its key, and the toast says 58 approved. 2 failed., with Undo`
20. `the menu shows Sure proposals alone until the shared ones arrive, and those of an earlier selection never show`

The existing tests of Approve for a selection choose `Sure proposals` in the menu, and expect a call without a key. The
test of a second click on Approve expects the menu button to be disabled while the write runs.

### 5. End to end

Owner: `tests/e2e/app.spec.ts`.

The test `Approve for a selection, then Undo of its approval, makes the transactions pending and leaves no records` is
changed, not joined by another: its transactions have a Choice, and it approves the shared proposal in the menu. The
Sure path stays with the component and unit tests.

### 6. Speed

Owner: `tests/performance/reconciliation.large.test.ts`.

21. `lists the shared proposals of 10,000 selected transactions`: within 200 ms, by ids and by the filters.

### 7. Docs, gallery, and version

- `docs/classification-rules.md`, Approve: the workflow of a selection, what is shared, and what Approve with a shared
  proposal does.
- `docs/design/user-interface.md`, Reconciliation: the menu of the selection bar.
- The gallery: Approve with its menu, with `Sure proposals` alone and with a list long enough to scroll.
- `CHANGELOG.md` and `package.json`: Approve a Shared Proposal.

Checks: typecheck, lint, all unit and component tests, `npm run test:seed`, the build, the hidden e2e, and the
performance test of part 6. Full checks run only while no other session runs its own.

## Out of scope

- The level Auto, and any approval without asking.
- Vacations added later, and a change of the category of an existing expense.
- A shared proposal for a part of the selection, and shared matches with a target.
- A faster Approve.
