# Plan: Auto Approval

Status: Approved (2026-12-14)

## Reference

[design-2026-12-14-12-07-auto-approval.md](../design/design-2026-12-14-12-07-auto-approval.md)

The build starts after Approve a Shared Proposal is merged, from a branch with `main` merged in: both releases change
the loop of `batchApprove`. One migration. Each part is its own commit and leaves the app working. The version is the
next one at the release.

## Behaviors to test

Tests go through the services of `createServices`, with invented accounts, rules, and amounts.

### 1. The permission of a rule

Owner: `tests/unit/rules/rules.crud.test.ts`.

1. `a Sure rule of one result keeps its auto approval and is read back with it, and a rule without it has it off`
2. `auto approval is stored as off for a Suggestion and for a rule of several results, and a change of the level to Suggestion turns it off`
3. `list sorts the rules by auto approval`

Owner: `tests/unit/rules/rules.builtin.test.ts`.

4. `update of a built-in rule changes its auto approval, and Remove All Data turns it off`
5. `auto approval sent to Vacations fails with A built-in rule keeps its name and its result`

Owner: `tests/unit/rules/rules.file.test.ts`.

6. `a rules file writes and reads the auto approval of a rule of the user and of a built-in rule, and a rule without it has it off`
7. `a rule of the file that differs from the stored one only in auto approval is different, of the user and built-in`

### 2. Approval at the end of an import

Owner: `tests/unit/proposals/proposals.auto.test.ts` (new).

8. `an import approves the transactions it created whose Sure rule has auto approval, and answers how many`
9. `a Sure rule without auto approval, a Suggestion, a Choice, and a Conflict stay on Pending, and the import answers null when nothing was allowed`
10. `of two rules with one equal result one Sure rule with auto approval is enough`
11. `a match of Ignore with auto approval ignores the transaction, and is counted as ignored`
12. `an option Vacations added keeps the transaction on Pending`
13. `a transaction pending before the import, and one the import updated or changed, stay on Pending`
14. `a transaction whose approval was undone stays on Pending after its file is imported again`
15. `create and update of a rule with auto approval approve nothing by themselves`
16. `a disabled rule with auto approval approves nothing`
17. `a transaction a table refused stays on Pending with its proposal and is counted as failed, and the others are approved`

### 3. Linked matches

Owner: `tests/unit/proposals/proposals.auto.test.ts`.

18. `a transfer with an exact other side pending from an earlier import approves both, also when Opposite side of transfer alone has auto approval`
19. `a close transfer and one with two exact other sides stay on Pending`
20. `a commission of an approved operation is approved, and one of a pending operation only when the operation is allowed too`
21. `a refund and a tax follow the operation they are linked to by the same rule`
    - `a commission, a tax, and a refund that waited for their operation are approved with it when an import brings it`
    - `a commission that waited for its operation stays on Pending when its own rule or that of the operation has no auto approval`
    - `a commission that waited with one side of a transfer is approved when an import brings the other side`
22. `a rule of the user that takes the target of a built-in rule is asked for the permission, not the built-in rule`

### 3a. The save of a rule

Owner: `tests/unit/proposals/proposals.save-rule.test.ts` (new).

- `a save of a rule with auto approval answers how many it approves and ignores, and stores nothing until it is confirmed`
- `a confirmed save stores the rule and approves its Sure matches on Pending as one approval of a selection, which undo makes pending again`
- `a save stores the rule without asking when it has no auto approval, is disabled, or has nothing to approve`
- `the numbers are those of the values sent: changed conditions of a stored rule, and a new rule`
- `a save approves only what the saved rule allows, not the Sure matches of other rules with auto approval`
- `a built-in rule approves both sides of its transfers and counts both`
- `a save approves the commission that waited for an operation of the rule, and leaves a commission of a pending operation`
- `an approval that was undone is counted and approved again by a confirmed save`
- `a refused rule answers its issues and approves nothing, and a transaction a table refused is counted as failed`
- `the import of a rules file approves nothing`

### 4. One approval

Owner: `tests/unit/approvals/approvals.list.test.ts`.

23. `the automatic approvals of an import are one approval of a selection, with their rules, in the filters Approval and Rule`

Owner: `tests/unit/approvals/approvals.undo.test.ts`.

24. `undo of the automatic approval of an import makes its transactions pending and restores the ignored ones`

### 5. Classification Rules

Owner: `tests/component/pages/ClassificationRulesPage.test.tsx`.

25. `Enable auto approval stands beside Level, is off and disabled without one result and the level Sure, and Save sends it`
26. `the dialog of a built-in rule has Enable auto approval, and that of Vacations has none`
27. `the column Auto Approval and Rule Details show which rules have it`

- `Save of a rule that would approve asks with the numbers, and Save and Approve stores it and shows the toast`
- `Cancel of the question goes back to the dialog with every value the user entered, and stores nothing`
- `a refusal after the question is shown in the dialog of the rule`
- `the dialog of a built-in rule asks in the same way`

### 6. The result of an import

Owner: `tests/component/data/StatementWizard.test.tsx`.

28. `an action of the result is in the footer before Close, and is gone once it is done`

Owner: `tests/component/pages/TransactionsPage.test.tsx`.

29. `the result names the records approved, ignored, and not approved automatically, each only above 0, and none of them when nothing was`
30. `Undo Approvals asks with what it does, undoes the approval of the import, and the result says 16 approvals undone`
31. `a refused undo keeps its dialog open with the reason, and Cancel undoes nothing`
32. `the result has no Undo Approvals when every approval was refused`

### 7. End to end

Owner: `tests/e2e/app.spec.ts`.

33. `an import with a rule with auto approval approves its transaction, and Undo Approvals makes it pending again`

### 8. Speed

Owner: `tests/performance/classification-rules.large.test.ts`.

The test `a statement import of 1,000 transactions stays within the limit it has without built-in rules, plus a half`
runs without auto approval and keeps its limit.

34. `a statement import that approves 1,000 transactions stays within its limit`: the limit is set after the first
    measurement and told in the report. The matches of the transactions are read together, not one by one.

- `the number of a save over 10,000 transactions, and a confirmed save that approves 500, stay within their limits`: set
  after the first measurement and told in the report.

### 9. Migration, docs, gallery, and version

- One migration: `rules.auto_approve`, and the views `rules_with_conditions` and `rules_list` made again, with every
  view that reads them. It is run by hand on a development database of invented data, and the rules, the proposals,
  and their counts are compared before and after. No test keeps it.
- `docs/classification-rules.md`: Rules, Built-in rules, Rules file, and the capability **Auto approval**.
- `docs/transactions.md`: what an import reports.
- `docs/design/user-interface.md`: the result of the import, and the dialogs, the column, and the details of
  Classification Rules.
- `docs/architecture/grand-capital.c4`: the description of the box of the rules.
- `electron/README.md`: the approver that `ProposalService` sets, where the other sources are named.
- The gallery: both dialogs with the checkbox, the column, and the result of an import with approvals, with a
  refusal, and after the undo.
- `CHANGELOG.md` and `package.json`: Auto Approval.

Checks: typecheck, lint, all unit and component tests, `npm run test:seed`, the build, the hidden e2e, and the
performance test of part 8. Full checks run only while no other session runs its own.

## Out of scope

- Automatic approval after a change of a rate, and after the import of a rules file.
- Auto approval of a Suggestion or of Vacations, and another limit for a close match on a named account.
- A filter of the rules by auto approval, and a mark of automatic approvals in Reconciliation.
- Vacations added later.
- A faster Approve.
