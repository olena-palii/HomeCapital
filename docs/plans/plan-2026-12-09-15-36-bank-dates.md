# Plan: Bank Dates

Status: Approved (2026-12-09)

## Reference

[design-2026-12-09-15-36-bank-dates.md](../design/design-2026-12-09-15-36-bank-dates.md)

## Behaviors to test

Existing tests that read `bank_date` or `bank_time` move to `date` and `time` as part of the steps below; the lines
here are the new or changed behaviors only.

### Dates of a transaction

1. a row of a statement in Prague keeps the date and the time the file wrote, and its utc_datetime is the moment in
   UTC → tests/unit/transactions/transactions.zones.test.ts
2. a row just after midnight in Prague stays on its own day, and its year and rate are those of that day →
   tests/unit/transactions/transactions.zones.test.ts
3. a row without a time has no time and no utc_datetime → tests/unit/transactions/transactions.zones.test.ts
4. a row of a statement in UTC has the utc_datetime of its date and time →
   tests/unit/transactions/transactions.zones.test.ts
5. a row with a bank_transaction_id imported again with another zone is a duplicate and keeps its utc_datetime →
   tests/unit/transactions/transactions.zones.test.ts
6. the balance of an account on December 31 leaves out a row of a Prague statement dated January 1 at 00:30 →
   tests/unit/account-balances/account-balances.test.ts
7. the condition field Date fits a transaction by the date the file wrote, and Bank Date is not a field →
   tests/unit/rules/rule-conditions.test.ts
8. Export All writes date and time as the file wrote them, without utc_datetime and statement_position →
   tests/unit/data-transfer/data-transfer.test.ts
9. the export of transactions offers neither utc_datetime nor statement_position →
   tests/unit/transactions/transactions.list.test.ts

### Checks of a date

10. a row with a time whose moment is after now fails on time, and one a minute before now is stored →
    tests/unit/transactions/transactions.import.test.ts
11. a row without a time dated tomorrow is stored, and one dated the day after tomorrow fails on date →
    tests/unit/transactions/transactions.import.test.ts
12. an expense made of a transaction dated tomorrow is created with that date →
    tests/unit/transaction-links/transaction-links.create.test.ts

### Order of a statement

13. the rows of an oldest-first file get the statement_position of their row number →
    tests/unit/transactions/transactions.order.test.ts
14. the rows of a newest-first file are counted from the last row →
    tests/unit/transactions/transactions.order.test.ts
15. with the order auto, a file whose first date is before its last is read oldest first, and one whose first date
    is after its last newest first → tests/unit/transactions/transactions.order.test.ts
16. with the order auto, a file whose first and last dates are equal is read newest first →
    tests/unit/transactions/transactions.order.test.ts
17. the positions follow the row numbers of the file across the steps that took the rows →
    tests/unit/transactions/transactions.order.test.ts
18. a row of a later import keeps the statement_position of the file that created it →
    tests/unit/transactions/transactions.order.test.ts
19. a row of an own file has no statement_position and no utc_datetime →
    tests/unit/transactions/transactions.order.test.ts
20. a row order that is not auto, oldest-first, or newest-first fails the import on row_order and stores nothing →
    tests/unit/transactions/transactions.order.test.ts
21. sequence puts transactions of one date by utc_datetime, those without one first →
    tests/unit/transactions/transactions.list.test.ts
22. sequence puts transactions of one date without a time by the start of the period of the statement that created
    them, a statement imported later but starting earlier first → tests/unit/transactions/transactions.list.test.ts
23. sequence puts statements with the same start by their id, and the rows of one statement by statement_position →
    tests/unit/transactions/transactions.list.test.ts
24. transactions are listed by sequence, newest first, by default →
    tests/unit/transactions/transactions.list.test.ts

### Statement formats

25. a format is created with the row order auto, and a row order that is not one of the three fails on row_order →
    tests/unit/statement-formats/statement-formats.crud.test.ts
26. the formats file keeps row_order, and a format of a file without one is read as auto →
    tests/unit/statement-formats/statement-formats.file.test.ts

### Order of records

27. expenses of one date are listed by the sequence of their transactions, those typed by hand after them, by
    default → tests/unit/expenses/expenses.list.test.ts
28. transfers of one date are listed by the sequence of their transactions by default →
    tests/unit/transfers/transfers.list.test.ts
29. investments of one date are listed by the sequence of their transactions by default →
    tests/unit/investments/investments.list.test.ts
30. crypto investments of one date are listed by the sequence of their transactions by default →
    tests/unit/crypto-investments/crypto-investments.list.test.ts

### Pages

31. applyFormat gives the number in the file of each row of a step, a row two steps take with the same number in both
    → tests/unit/renderer/csv/format.test.ts
32. the format editor shows Row Order, a new format starts with Auto, and Save stores the chosen order →
    tests/component/data/FormatEditor.test.tsx
33. the step Format of the wizard fills Row Order from the format that fits the file, Auto without one, and the
    import gets the chosen order and the positions of the rows → tests/component/data/StatementWizard.test.tsx
34. the import of a statement passes the row order of the wizard as row_order →
    tests/component/pages/TransactionsPage.test.tsx
35. the table of transactions has no Bank Date and Bank Time, and the details show UTC Date Time only for a
    transaction with a time → tests/component/pages/TransactionsPage.test.tsx
36. the tab Pending of Reconciliation asks for transactions by sequence, oldest first →
    tests/component/pages/ReconciliationPage.test.tsx

### Performance

37. the first page of 200,000 transactions in the default order comes back quickly →
    tests/performance/transactions.large.test.ts
38. the first page of 10,000 expenses made of transactions in the default order comes back quickly →
    tests/performance/reconciliation.large.test.ts

## Out of scope

- Matching the two sides of a transfer by utc_datetime: its own release.
- A zone per account, and showing dates in a zone of the user.
- A column Row Order on the page Statement Formats.
