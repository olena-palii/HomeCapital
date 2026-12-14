# Design: Auto Approval

Status: Approved (2026-12-14)

## Problem

A rule marked Sure still waits for a click on Approve after every import. This release lets the user allow a rule to
approve without asking: a new transaction it is Sure about is approved at the end of the import, and what is already on
Pending when the rule is saved, after the user confirms it.

## Terms

| Term          | Meaning                                                                                       |
| ------------- | --------------------------------------------------------------------------------------------- |
| Auto approval | the permission of a rule to approve its Sure matches without a click on Approve, off at first |
| Allowed match | the one match of a Sure proposal, which at least one Sure rule with auto approval gives       |

## How it works

| Rule                      | Level    | Auto approval |
| ------------------------- | -------- | ------------- |
| Streaming                 | Sure     | on            |
| Corner shops              | Sure     | off           |
| Opposite side of transfer | By match | on            |

An import adds five transactions:

| Transaction                                           | Proposal                      | After the import |
| ----------------------------------------------------- | ----------------------------- | ---------------- |
| a payment for streaming                               | Expense · Subscriptions, Sure | Approved         |
| a payment at a corner shop                            | Expense · Groceries, Sure     | Pending          |
| a transfer, its other side pending, 1 day apart       | Transfer to it, Sure          | both Approved    |
| a transfer, its other side pending, 8 days apart      | Transfer to it, Suggestion    | Pending          |
| a payment for streaming, in a vacation that covers it | `2 options`, a Choice         | Pending          |

The result of the import says `3 records approved automatically`, with **Undo Approvals**.

### What an import approves

- The transactions the import created, and those pending from before whose pair it brought: the other side of an
  allowed match of a transfer, and a commission, a tax, or a refund with an allowed match whose operation the import
  approves.
- Any other transaction pending from before, and one the import updated or changed, is left for the user. So a
  transaction whose approval was undone is never approved again by a later import of the same row.
- A commission, a tax, or a refund linked to a pending operation needs the operation approved first. The operation is
  approved only when its own match is allowed. Otherwise both stay on Pending.
- A Suggestion, a Choice, and a Conflict are never approved automatically.
- Of several rules with one equal result, one Sure rule with auto approval is enough.
- When a rule of the user takes the target of a built-in rule, the permission is that of the rule of the user, as the
  result is.
- A match of Ignore is allowed as any other: the transaction is ignored.

### What the save of a rule approves

- A save of an enabled rule with auto approval, new or changed, of the user or built-in, approves the transactions on
  Pending with an allowed match of this rule. With them go the other sides of its transfers, and the commissions,
  taxes, and refunds with an allowed match whose operation it approves.
- It asks first, with their number. Until the user confirms, nothing is stored: the rule stays as it was.
- It asks on every save that would approve something, not only when auto approval is turned on. With nothing to
  approve the rule is stored without asking.
- A commission, a tax, or a refund of this rule whose operation is pending stays on Pending with it.
- A transaction whose approval was undone counts as any other on Pending, so it is in the number.
- The import of a rules file and Remove All Data approve nothing.

### What it leaves behind

- All of it is one approval of a selection. The filters Approval and Rule, Undo, and the details of a transaction work
  as after Approve.
- A refusal of a table stops neither the import nor the other approvals: the transaction stays on Pending with its
  proposal, and the result counts it.
- The import and its approvals are one database transaction, and so are the save of a rule and its approvals.
- A transfer in two currencies that is compared by a rate not stored yet is not Sure at the import. Its proposal is worked
  out again when the rate arrives, and it waits for the user.

## Public interface

`RuleService`:

- `auto_approve: boolean` in a rule as it is read, in `create`, in `update`, and in a rules file. False when not given.
- A rule that is not Sure, or has several results, keeps `auto_approve` as false, whatever is sent: a change of the
  level to Suggestion turns it off.
- A built-in rule takes it, as it takes `enabled`. Vacations does not: it fails with
  `A built-in rule keeps its name and its result`, as its other values do.
- A rules file holds it for every rule but Vacations. Two rules that differ only in it are not equal, so the import of
  the file asks. Remove All Data turns it off for the built-in rules.

`TransactionService.importStatement` answers one more value:

```ts
type StatementImportResult = ImportResult & {
  // ... as today
  /** What the rules with auto approval did with the transactions the import created; null when they did nothing. */
  auto_approved: { approved: number; ignored: number; failed: number; approval_id: number | null } | null;
};
```

`approved` counts the other sides too. `approval_id` is null when every approval was refused. The undo is
`approvals.undo({ approval_id: [id] })`, as in the toast of Approve.

`ProposalService`:

```ts
/** Stores a rule as `RuleService` does, and approves what it allows on Pending once the user confirmed it. */
saveRule(
  id: number | null, // null for a new rule
  values: RuleValues,
  options?: { confirmed?: boolean },
): Result<
  | { saved: false; approves: number; ignores: number } // nothing was stored: ask the user
  | { saved: true; rule: RuleRow; auto_approved: AutoApproval | null }
>;
```

The issues are those of `create` and `update` of `RuleService`. The numbers are worked out with the rule stored, inside
a database transaction that is undone, so they are those of the values of the dialog.

## Data model

`rules.auto_approve`: a boolean, not null, false by default. `rules_with_conditions` and `rules_list` read it, so the
migration makes the two views again. Rules of existing databases have it off. `proposal_options` does not change: the
permission is read from the rules when an import ends.

## Module shape

- `electron/db/schema/rules.ts` and one migration.
- `electron/services/rules.ts`: the field, its check, the rules file, and the first values of the built-in rules.
- `electron/services/transactions.ts`: `setImportApprover(source)`, as `setProposalKinds` is set today.
  `importStatement` calls it with the ids of the transactions it created, after the proposals are worked out and the
  order is written, inside its database transaction.
- `electron/services/proposals.ts`: the approver. It picks the allowed matches and gives them to the loop of
  `batchApprove`, which approves, counts, and records. Without an enabled rule with auto approval it does nothing.
  `saveRule` is there too, as `RuleService` does not know proposals, and picks by the same code.
- `src/pages/ClassificationRulesPage.tsx`: the dialogs, the column, and the details.
- `src/components/data/import/`: an action of a result, which the wizard draws in its footer.
- `src/pages/TransactionsPage.tsx`: the line of the result and the undo, with `UndoApprovalDialog`.

## The pages

**Rule dialog.** Beside Level, under the line of Name, always shown:

```
Level
[ Suggestion | Sure ]    [x] Enable auto approval
                         Sure matches are approved without asking.
```

With several results Level is disabled and on Suggestion. Without the level Sure the checkbox is cleared and disabled,
with the line `Only for a Sure level.` Back on Sure it stays off until the user turns it on.

**Built-in rule dialog.** Exact match and Close match are sections, each with its Level as one disabled button. The same
checkbox with the same hint stands beside the Level of Exact match. Close match of a transfer says
`Sure on a named account.` beside its Level. Vacations has no checkbox.

**Confirmation of Save.** A warning over the dialog of the rule, which stays open with everything the user entered:

```
(!)  Approve 42 transactions?
     This rule has auto approval. Saving it approves 37 pending transactions now.
     It ignores 5 pending transactions.

                                        [Cancel]  [Save and Approve]
```

A line of 0 is left out, and the title counts both. Cancel, X, and Esc go back to the dialog of the rule. While it saves,
the button says `Saving...` and nothing closes. A refusal of the rule closes the confirmation and is shown in the
dialog of the rule. After the save a toast says what was done, in the words of the toast of Approve on Reconciliation.
The undo is on Reconciliation, by the filter Approval.

**Classification Rules.** The column **Auto Approval** after Level, a check for a rule that has it and empty otherwise,
sortable. Rule Details shows the same value.

**Result of the import.** Lines under the counts, each shown when its count is above 0:

```
Successfully imported 120 records
14 records approved automatically
2 records ignored automatically
1 record could not be approved automatically
```

**Undo Approvals** (`Undo2`) is in the footer before Close while there is an approval. It asks in the dialog of Undo of
Reconciliation, and after it the line `16 approvals undone` takes the place of the lines of approval. A refusal is
shown in the dialog.

## Performance

An import without auto approval keeps its limits. An automatic approval takes as long as Approve takes for the same
transactions: about 2.4 s for 500 and 16 to 18 s for 4,000, added to the import. The wizard shows its panel
`Importing data...` until both are done. The save of a rule takes as long for what it approves, and its number takes
about as long as a save without approvals.

## Architecture map

The description of the box of the rules in `docs/architecture/grand-capital.c4`: a rule may approve at the end of an
import and when it is saved.

## Boundaries

- The dialogs of Classification Rules save through `ProposalService.saveRule`. `RuleService.create` and `update` approve
  nothing.
- A rule still writes no record: records are made only through `TransactionLinkService`, and an approval is remembered
  only through `ApprovalService`.
- `TransactionService` knows neither rules nor proposals: it calls the approver that `ProposalService` sets.
- The pages do not decide what is approved.
- The release is built on Approve a Shared Proposal, as both change the loop of `batchApprove`.

## Documents to change

- `docs/classification-rules.md`: Rules, Built-in rules, Rules file, and a capability **Auto approval**.
- `docs/transactions.md`: what an import reports.
- `docs/design/user-interface.md`: the result of the import and Classification Rules.
