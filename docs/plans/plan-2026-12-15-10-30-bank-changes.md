# Plan: Bank Changes

Status: Approved (2026-12-15)

## Reference

[design-2026-12-15-10-00-bank-changes.md](../design/design-2026-12-15-10-00-bank-changes.md)

## Behaviors to test

Owner: `tests/unit/proposals/proposals.bank.test.ts` (new): what is asked about, and the answer.

1. `an import that changes the description of an approved transaction so that its rule gives another result puts it on Pending with the Choice of the new option and Keep as is, and leaves its record as it is`
2. `Approve of Keep as is changes nothing, the transaction is approved, and the same import again asks nothing`
3. `Approve of the new option deletes the record and makes the one of the option, the transaction is approved`
4. `a record made by New record, and an ignored transaction, are asked about too; an ignored one is restored by the new option and stays ignored by Keep as is`
5. `a change that keeps the result asks nothing and the record follows it, a change after which no rule fits asks nothing, and a write of a rule opens and ends no review`
6. `a linked option is the same as the record only with the same target`
7. `a later import that makes the result the same again, and the undo of the import that changed it, end the review`
8. `a transaction of several records whose amount changed shows the reason without a Choice, and one whose description changed is not asked about`
9. `a review of the bank and a review of a vacation open together give one Choice: the options of the rules, the category of the vacation when none of them is it, then Keep as is, and any answer ends both`
10. `Approve of the new option undoes what Approve linked to the old record and leaves what was linked by hand without the link`
11. `batchApprove of Sure proposals and auto approval leave a review of the bank, even with a Sure option of a rule with auto approval`
12. `the shared proposals join a review of the bank by the options of the rules, never by Keep as is`
13. `of gives the time and the fields of the last import that wrote the transaction`

Owner: `tests/unit/transactions/transactions.import.test.ts`.

14. `the result of an import counts the transactions whose review of the bank it opened`

Owner: `tests/unit/transactions/transactions.status.test.ts`.

15. `a transaction with an open review of the bank is pending in the list, the counts of the tabs, and the filters Status, Proposal, and Level, and its row gives the reason`

Owner: `tests/unit/approvals/approvals.bank.test.ts` (new): the answer as an approval.

16. `undo of the new option deletes its record and makes the replaced one again with its values, its approval, and its source, and opens the review again`
17. `undo of the new option of an ignored transaction ignores it again`
18. `what went back to Pending with the old record stays there after the undo, with its proposal`
19. `undo of Keep as is opens the review again`
20. `both answers are manual approvals with their time, and Keep as is has no rule`
21. `undo of a selection leaves a record edited after the answer, and counts the replaced records it makes again`

Owner: `tests/unit/proposals/proposals.stored.test.ts`.

22. `services made again on the same database read the open reviews of the bank without writing a row`

Owner: `tests/component/pages/ReconciliationPage.test.tsx`.

23. `the details of a review of the bank show Changed by the bank with the time and the fields, the options, and Keep as is without Edit, with New record and Ignore disabled`
24. `the question of Undo says how many records are made again`

Owner: `tests/component/pages/TransactionsPage.test.tsx`.

25. `the result of an import says how many approved transactions moved to Pending, changed by the bank, and nothing when none did`

Owner: `tests/performance/classification-rules.large.test.ts`.

26. `an import that changes the descriptions of 2,000 approved transactions, half of which get a review`, and `Approve of a shared proposal of 1,000 reviews of the bank`, their limits set from the first measurement. The other limits of the performance tests stay.

## Order

1. The migration, the review of a changed description, and its two answers (1 to 3, 15).
2. What is asked about and what ends a review (4 to 8, 13, 14, 22).
3. With a vacation, links, and Approve of many (9 to 12).
4. The answers as approvals, with their undo (16 to 21).
5. The pages and the gallery (23 to 25).
6. Performance (26), the docs, the changelog, and the version, with the name `Bank Changes`.

## Out of scope

As in the design.
