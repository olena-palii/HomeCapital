# Plan: Late Vacations

Status: Approved (2026-12-15)

## Reference

[design-2026-12-14-19-39-late-vacations.md](../design/design-2026-12-14-19-39-late-vacations.md)

## Behaviors to test

Owner: `tests/unit/proposals/proposals.reviews.test.ts` (new): what comes back, and the answer.

1. `a period added to Vacations puts an approved expense of a chosen category dated within it back on Pending, with the Choice of the result category first and its own category second, and leaves the expense as it is`
2. `Approve of the result category changes only the category of the expense, which keeps its id and its description, and the transaction is approved`
3. `Approve of the current category does not write the expense, and the next save of Vacations does not ask again`
4. `an expense outside the period, of a category that is not chosen, with the result category already, one a condition of Vacations does not fit, a linked refund, and a transaction of several records stay approved`
5. `an expense made by New record, and one whose category the user changed, come back too`
6. `an expense approved while Vacations already fitted it is not asked about, when another period is added`
7. `a longer period, a category added, a condition removed, and the rule enabled again bring back what they fit now`
8. `a review ends when the period is removed or shortened, the rule is disabled, or the expense gets a category outside the rule; an expense already answered keeps its category`
9. `the refunds linked to an answered expense take its new category`
10. `batchApprove of Sure proposals and auto approval leave an open review`
11. `the shared proposals join a review with pending transactions of the same option, and their Approve answers it and makes the others`
12. `the save of Vacations answers how many reviews it opened, and the save of any other rule 0`
13. `the import of a rules file that changes Vacations brings back what it fits`

Owner: `tests/unit/transactions/transactions.status.test.ts`.

14. `a transaction with an open review is pending in the list, the counts of the tabs, and the filters Status, Proposal, and Level, and its row says review`

Owner: `tests/unit/transaction-links/transaction-links.create.test.ts`.

15. `a transaction with an open review takes no new record, and stays a target of a refund and of a commission`

Owner: `tests/unit/approvals/approvals.reviews.test.ts` (new): the answer as an approval.

16. `undo of an answer gives the expense its previous category, keeps its other values, deletes nothing, and opens the review again, for both answers`
17. `undo after the undo of an answer undoes the approval that made the expense`
18. `an automatic approval answered by the user is manual, and automatic again after the undo of the answer`
19. `the date of an answered transaction is the day of the answer, in its row and in the filters of the date`
20. `the filter Rule and the details give Vacations after the result category, and the rules that made the expense after the current one`
21. `neither an answer nor its undo makes the expense edited, and an edit after the answer does`
22. `undo of a selection leaves an expense edited after its answer, and undo of one gives it the previous category`
23. `undo leaves an expense whose previous category was deleted, and counts it as kept`
24. `an answered expense linked by hand to an undone record is deleted with its answer`

Owner: `tests/unit/proposals/proposals.stored.test.ts`.

25. `services made again on the same database read the open reviews without writing a row`

Owner: `tests/component/pages/ReconciliationPage.test.tsx`.

26. `the details of a review show the two options without Edit, the line Current category, and New record and Ignore disabled`
27. `the question of Undo says how many expenses get their previous category back`

Owner: `tests/component/pages/ClassificationRulesPage.test.tsx`.

28. `Save of Vacations that opened reviews shows how many transactions moved to Pending, and no toast when none did`

Owner: `tests/performance/classification-rules.large.test.ts`.

29. `the save of Vacations that opens 1,000 reviews`, and `Approve of a shared proposal of 1,000 reviews`, their limits set from the first measurement. The other limits of the performance tests stay.

## Order

1. The migration, the review opened by a period, and its answer (1 to 3, 14).
2. What comes back and what ends a review (4 to 9, 13, 15, 25).
3. Approve of many (10 to 12).
4. The answer as an approval, with its undo (16 to 24).
5. The pages and the gallery (26 to 28).
6. Performance (29), the docs, the changelog, and the version 0.94.0 with the name `Late Vacations`.

## Out of scope

As in the design.
