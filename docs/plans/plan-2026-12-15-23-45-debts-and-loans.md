Status: Approved (2026-12-15)

# Plan — Debts and Loans

Status: Approved (2026-12-15)

## Reference

[design-2026-12-15-23-27-debts-and-loans.md](../design/design-2026-12-15-23-27-debts-and-loans.md)

## Behaviors to test

1. a debt added by hand is listed with Direction, Amount, To repay equal to Amount, Repaid 0, Status Open, and the
   warning of no opening transaction → tests/unit/debts/debts.list.test.ts
2. a debt needs a Name, a Direction, a Currency, and a Start; Amount and To repay above zero and a Deadline not before
   Start, each refused on its field → tests/unit/debts/debts.crud.test.ts
3. New record → Debt opens a debt of the transaction: name from the description, else `Borrowed 2026-03-12`; Amount,
   Currency, and Start from the transaction; the transaction is approved → tests/unit/debts/debts.opening.test.ts
4. an opening of the wrong sign is refused, and Amount, Currency, and Start of a debt with an opening are locked
   → tests/unit/debts/debts.opening.test.ts
5. a repayment adds to Repaid, several repayments of one transaction pay several debts, and Progress goes above 100%
   when more came back → tests/unit/debts/debts.repaid.test.ts
6. a repayment in another currency counts at the rate of its date in the currency of the debt
   → tests/unit/debts/debts.repaid.test.ts
7. a repayment of the wrong sign, of a closed debt, or of a debt without an opening is refused
   → tests/unit/debts/debts.repaid.test.ts
8. a debt is Closed on the date of the repayment that reached To repay, and Open again when that repayment goes away
   → tests/unit/debts/debts.status.test.ts
9. Status is Overdue for an open debt with a Deadline before today, never for a closed one or one without a Deadline
   → tests/unit/debts/debts.status.test.ts
10. Close fixes To repay at Repaid and gives Cost, Earned, or Forgiven; Reopen removes it; Reopen of a repaid debt and a
    second Close or Reopen are refused → tests/unit/debts/debts.close.test.ts
11. the list filters by Direction, Status, and no opening, sorts, and searches by the name
    → tests/unit/debts/debts.list.test.ts
12. records(id) lists the opening and the repayments oldest first with both amounts and the rate quality
    → tests/unit/debts/debts.records.test.ts
13. deleting a debt deletes its records and puts their transactions back on Pending
    → tests/unit/debts/debts.crud.test.ts
14. undo of the approval that opened a debt deletes the debt, and is refused while the debt has a repayment
    → tests/unit/approvals/approvals.undo.test.ts
15. a rule result Debt with a Direction and Deadline after (days) proposes a debt only to a transaction of its sign,
    and approving it opens the debt → tests/unit/proposals/proposals.debts.test.ts
16. Debt repayment offers an open debt to a transaction of its repayment sign: Sure for the exact rest, Suggestion for
    a close match or a part, nothing above the rest plus the close percent, a Choice for several debts
    → tests/unit/proposals/proposals.debts.test.ts
17. Debt repayment gives way to any other option, and auto approval takes only its exact match
    → tests/unit/proposals/proposals.debts.test.ts
18. the capital of a day is less the rest of the Borrowed debts open on that day, and nothing of closed or Lent debts
    → tests/unit/capital-reports/capital-reports.composition.test.ts
19. Export All writes debts.csv, and a backup carries the debts → tests/unit/data-transfer/data-transfer.test.ts
20. the Debts page lists debts with Direction icon, Progress, Status, and the warning of no opening, and adds, edits,
    deletes, and exports them → tests/component/pages/DebtsPage.test.tsx
21. Debt Details shows the values, Close or Reopen, and the sections Opening and Repayments, each line opening its
    transaction → tests/component/pages/DebtsPage.test.tsx
22. New record on Reconciliation offers Debt and Debt Repayment, the latter with the open debts of the sign that
    repays them → tests/component/pages/ReconciliationPage.test.tsx
23. the rule dialog offers the result Debt with Direction and Deadline after (days), and the built-in rule Debt
    repayment its close percent → tests/component/pages/ClassificationRulesPage.test.tsx
24. the Capital report shows the part Debts → tests/component/pages/CapitalReportPage.test.tsx
25. the Debts page appears in the menu under Accounts next to Accounts → tests/component/layout/App.test.tsx

## Out of scope

- Debts in the other reports: the balances, cash flow, a debts report.
- Linking an opening to a debt added by hand: such a debt takes no repayment.
- Interest of a loan apart from To repay, and splitting a payment into the repayment and its interest.
- A debt record typed by hand without a transaction.
