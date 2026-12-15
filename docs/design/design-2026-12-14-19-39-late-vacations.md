# Design: Late Vacations

Status: Approved (2026-12-14)

## Problem

Vacations offers the category of a vacation only for pending transactions. When the user adds a vacation after its
expenses were approved, they keep their usual categories, and the only way back is Undo, which deletes the expenses
with their descriptions. The app must ask about these expenses again and change their category in place.

## Examples

Vacations has the result Vacation and the categories Groceries, Restaurants, and Transport. The user adds the period
2027-07-01 to 2027-07-14 and saves:

| Expense approved before                                | After Save                            |
| ------------------------------------------------------ | ------------------------------------- |
| SILPO, Groceries, 2027-07-03                           | Pending, Choice: Vacation, Groceries  |
| Cafe, 2027-07-05, proposed Restaurants, made Groceries | Pending, Choice: Vacation, Groceries  |
| SILPO, Groceries, 2027-07-20                           | Approved: outside the period          |
| Rent, Housing, 2027-07-02                              | Approved: not a category of Vacations |
| Hotel, Vacation, 2027-07-02                            | Approved: has the category already    |
| Receipt, 2027-07-06, Groceries 30 and Pharmacy 20      | Approved: split by the user           |

The answer for SILPO, 2027-07-03, with the description `Picnic`:

| Action            | Expense                       | Transaction                     |
| ----------------- | ----------------------------- | ------------------------------- |
| Approve Vacation  | the same, Vacation, `Picnic`  | Approved                        |
| Approve Groceries | not written                   | Approved, not asked about again |
| Undo of either    | the same, Groceries, `Picnic` | Pending with the same Choice    |

## Behavior

**What comes back.** A write of Vacations opens a review of every transaction that Vacations fits after the write
and did not fit before it. Vacations fits a transaction when all of these hold:

- the rule is enabled and has a result category;
- the transaction is dated within a period, and every condition of the rule fits it;
- it is approved with exactly one record: an expense that is not a linked refund, made by Approve or by hand;
- the category of the expense is one of the categories of Vacations, and not its result category.

So a new or a longer period, a new category, or a removed condition opens reviews. An expense the user approved while
Vacations already fitted it is never asked about, as the user had the choice then. Enabling the rule after it was
disabled asks about every expense it fits.

**While a review is open.**

- The transaction is on Pending, with the level Choice, the proposal `2 options`, and two matches: the category of
  Vacations first, by `Built-in: Vacations`, then the category the expense has, by no rule, with the line
  `Current category`.
- The expense stays as it is everywhere else: in Expenses, in the reports, with its refunds and its linked fees. As
  the target of a refund or a commission the transaction counts as approved.
- Approve of Sure proposals and auto approval leave it, as any Choice. Approve of a shared proposal takes it together
  with other pending transactions that have the same option.
- New record and Ignore are disabled, as nothing of its amount is left. Its expense can be edited and deleted.

**The answer.** Approve of Vacation changes only the category of the expense; its linked refunds follow it, as after
any edit. Approve of the current category writes no expense. Both end the review and are an approval with Undo.

**What Reconciliation says of an answered transaction.** It is told by its last approval, the answer:

| What                             | After Approve Vacation      | After Approve Groceries                         |
| -------------------------------- | --------------------------- | ----------------------------------------------- |
| Approval, in the list and filter | Manual                      | Manual                                          |
| Approved, Approved From and To   | the day of the answer       | the day of the answer                           |
| Rule, in the details and filter  | Vacations                   | the rules of the approval that made the expense |
| Edited                           | by an edit after the answer | by an edit after the answer                     |

So an expense approved automatically and answered by the user is Manual. The answer itself is not an edit: after its
undo the expense is Automatic again, and Edited only when the user edited it. An answer about an expense made by New
record has a source and a mark too, as any approval; its answer Groceries has no rule, and the line Rule is left out.

**The end without an answer.** A review holds only while Vacations fits the transaction. When the period is removed or
shortened, the rule is disabled, or the user changes the category of the expense to one outside the rule, the
transaction is Approved again. An expense that already took the category of the vacation keeps it.

**Undo** of an answer gives the expense its previous category and opens the review again; nothing is deleted. An
expense edited after the answer is left by the undo of a selection; from the details it gets its previous category
too, and its other values stay. When the previous category was deleted meanwhile, the expense is
left as it is and counted as kept. Undo takes back the last approval of a transaction: the approval that made the
expense holds again after it, and can be undone next. An expense undone because it is linked to an undone record is
deleted as today, with its answer.

**Feedback.** Save of Vacations in its dialog that would open reviews asks first: `Move 12 transactions to Pending?`, with
Cancel and Save and Move; nothing is stored until it is confirmed. A save that opens none asks nothing. After the save
the toast says `12 transactions moved to Pending`, with Open to Reconciliation.

## Public interface

`ProposalService` (in `electron/services/proposals.ts`):

- `saveRule(id, values, options)`: the stored answer gets `reviews: number`, how many reviews the write opened; 0 for
  every rule but Vacations. Without `confirmed` a save that would open reviews stores nothing and answers
  `{ saved: false, reviews }`, as one that would approve does.
- `of(id)`: of a transaction with an open review gives the Choice of two matches. The key of each is the key of a
  result of a rule with that category, so `shared` and `batchApprove` join it with other pending transactions.
- `approve(id, key)` and `batchApprove(selection, key)`: end the review as above. `approved` counts it.

`TransactionService`:

- `list`, `statusCounts`, and the filters Status, Proposal, and Level: a transaction with an open review is `pending`
  and has a proposal. A listed row gets `review: boolean`.

`TransactionLinkService`:

- `records(id)` and `of(...)`: `status` is `pending` while a review is open.
- `create` still refuses such a transaction: `Transaction is approved`, as it does today.

`ApprovalService`:

- `undoCounts` and `undo`: `UndoApprovalCounts` gets `recategorized: number`, the expenses that get their previous
  category back. `records` and `edited` count only what is deleted.
- `of`, `ruleChoices`, the marks of listed rows, and the filters Approval and Rule read the last approval of each
  transaction. `of` also answers while a review is open.
- The answer and its undo write the category within `keeping`, so neither makes the expense edited.

The import of a rules file that changes Vacations opens reviews too, and its result stays as it is.

## Data model

New table `transaction_reviews`:

| column         | type    | notes                                      |
| -------------- | ------- | ------------------------------------------ |
| transaction_id | INTEGER | references `transactions`, cascade; unique |

A row is written by a write of Vacations and by Undo, and deleted by the answer. A row that no longer holds is not
read; it is not cleaned up.

`approval_items`:

| column               | type    | notes                                                                      |
| -------------------- | ------- | -------------------------------------------------------------------------- |
| action               | TEXT    | `made` (default) or `category`, the answer of a review                     |
| previous_category_id | INTEGER | references `categories`, set null; the category before, only of `category` |

`record_key` and `written_at` of an answer are those of the expense, as of an item that made one. The unique index on
`transaction_id` becomes one on `transaction_id` and `action`.

Views:

- New `open_reviews`: the rows of `transaction_reviews` that hold, with the expense, its category, and the candidate of
  Vacations. The only place that says whether a review is open.
- `counting_candidates`: two options of each open review, both of the rule Vacations.
- `transactions_list`, `transactions_plain`: `review`, and the status `pending` with it; `status_at` is the time of
  the answer when there is one, so the list and the filters Approved From and Approved To read the same day.
- `transaction_proposals`, `transaction_proposal_kinds`, `rules_list`: also read the transactions with an open review.

One migration, `0047_late_vacations`.

## Module shape

- `electron/db/schema/transactionReviews.ts`: the table and `open_reviews`.
- `electron/db/schema/approvals.ts`, `proposalCandidates.ts`, `transactions.ts`, `rules.ts`: the columns and views.
- `electron/db/proposal-options.ts`: a write of `transaction_reviews` works the options of its transactions out again.
- `electron/services/rules.ts`: tells its listener what Vacations was before a write.
- `electron/services/proposals.ts`: opens the reviews and applies the answers, the category through `ExpenseService`.
- `electron/services/approvals.ts`: the items of answers, and their undo.
- `electron/services/transactions.ts`, `transaction-links.ts`: `review` and the status shown.
- `src/pages/ReconciliationPage.tsx`, `src/pages/ClassificationRulesPage.tsx`, and the gallery.

No new domain.

## User interface

The details of SILPO on Pending:

```
Transaction Details                      Pending
[ New record ] (disabled)  [ Ignore ] (disabled)  [ Undo approval ]

Proposal: Choice
  Expense · Vacation                       [ Approve ]
    Built-in: Vacations
  Expense · Groceries                      [ Approve ]
    Current category

Linked Records
  Expense · Groceries      120.00 UAH
```

A match of a review has no Edit, as it makes no new record. Undo approval here undoes the last approval of the
transaction, most often the one that made the expense, as today. The question of Undo on Approved gets the line `12 expenses get their previous category back.`,
next to what it deletes, each line left out when it is 0.

The answered one on Approved:

```
Approved           2027-07-20 18:04
Approval           Manual
Rule               Vacations
```

## Performance

The limits of the performance tests for 200,000 transactions stay. A new test covers Save of Vacations that opens
1,000 reviews and Approve of a shared proposal for them; its limits are set from the first measurement.

## Architecture map

None.

## Boundaries

- The proposal is still worked out only in the views, and `proposal_options` is written only by `ProposalOptions`.
- `statusOf` and `statusesOf` still answer by the records alone, so what a transaction may be linked to does not
  depend on a review. Only what a page shows reads `review`.
- `transaction_reviews` is written only by `ProposalService`, and for an undo by `ApprovalService` through it.
- A rule never writes a record by itself: a review changes nothing until the user answers.

## Out of scope

- Reviews of transactions the bank changed. The table and the status are made so that they can use them later.
- Expenses without a transaction.
- A choice of a category other than the two offered: the user edits the expense.
