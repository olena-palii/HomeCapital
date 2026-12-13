# Plan: Other Side Accounts

Status: Approved (2026-12-13)

## Reference

[design-2026-12-13-03-37-other-side-accounts.md](../design/design-2026-12-13-03-37-other-side-accounts.md)

Release 0.85.0 on the branch `other-side-accounts`. No migration. Each part is its own commit and leaves the app
working.

## Behaviors to test

### 1. Import of both sides

Owner: `tests/unit/transactions/transactions.steps.test.ts`.

1. `a step that sets an account of a crypto exchange writes the other side of each row of a bank file on it, with the sign the step gives`
2. `a step may set an account of Cash`
3. `a step that sets an account of another bank or of a broker rejects the import with Account must be of the institution, Cash, or a crypto exchange, and stores nothing`
4. `the account of the file has to be of the institution, also when it is of Cash or of a crypto exchange`
5. `a file imported again adds no second other side: its rows are duplicates on both accounts`

Owner: `tests/unit/statement-imports/statement-imports.record.test.ts`.

6. `an import that wrote other sides has a statement of each account, and the history of both transactions names the file and one row number`

Owner: `tests/unit/statement-imports/statement-imports.undo.test.ts`.

7. `the undo of a bank statement deletes the other sides it wrote`

The test `an account a step sets has to be of the institution` is replaced by 3.

### 2. Statement formats

Owner: `tests/unit/statement-formats/statement-formats.crud.test.ts`.

8. `a format with a step that sets an account of Cash or of a crypto exchange is stored`
9. `a step that sets an account of another bank or of a broker is refused, and the message names the step`

Owner: `tests/unit/statement-formats/statement-formats.file.test.ts`.

10. `a formats file names an account of another institution with its institution, and the import of the file finds it`
11. `an account of the institution is found before one of another institution that reads the same`
12. `an account of Cash or of a crypto exchange the database lacks, or has twice, is an issue that names it`

### 3. Balance Check

Owner: `tests/unit/balance-checks/balance-checks.coverage.test.ts`.

13. `a bank statement that wrote other sides on an account of an exchange does not cover it: the account is None`
14. `own statements of the exchange cover it, whatever bank statements wrote on it`
15. `the first day of a bank statement is not the start of the account of the other side, and its last day does not end the check of a closed one`

Owner: `tests/unit/balance-checks/balance-checks.details.test.ts`.

16. `the stretches of an account do not name the bank statements that only wrote other sides on it`

Owner: `tests/unit/balance-checks/balance-checks.list.test.ts`.

17. `the balance of an account counts the other sides a bank statement wrote on it`

### 4. Sides of a transfer in one row

Owner: `tests/unit/proposals/proposals.rows.test.ts` (new). The tests of one row in `proposals.builtin.test.ts` move
here.

18. `money out of a bank and its other side on an exchange, read from one row, are one transfer, Sure from both sides`
19. `two transactions that are the only ones of their row are a transfer whatever their amounts, and the reason says by how much they differ`
20. `of two sides in a row the only one within the close percent is Sure, and the other gets no proposal of the rule with a taken side`
21. `two sides within the close percent are a Choice of both, the closest amount first`
22. `several sides, all outside the close percent, are a Choice of all of them, the closest amount first`
23. `one side outside the close percent, in a row that gave more, is a Suggestion`
24. `a side in another currency is compared by the stored rate, one whose amount the other side names counts as equal, and one without a rate comes last`
25. `the fee of a row is no side of its transfer, and the transfer stays Sure`
26. `the tax of a row is no side of its transfer`
27. `an equal payment of another row or of another file is no target while the row gives a side`
28. `in a row with a side on Cash and one on an exchange, the one within its percent is Sure and hides the other, and two within theirs are a Conflict`
29. `another close percent of Opposite side of transfer changes which side of a row is Sure`

### 5. Commission of a row

Owner: `tests/unit/proposals/proposals.rows.test.ts`.

30. `money out of a row not above the close percent of the operation is a Suggestion of its commission without a condition of the rule, and one above it has no proposal`
31. `one that equals the commission kept on the operation stays Sure and is its only target`
32. `a small payment of another row still needs a condition of the rule`
33. `another close percent of Commission of transaction works out again which transaction of a row is a fee and which is a side of the transfer`
34. `with Commission of transaction disabled its fee has no proposal of the rule and is still no side of the transfer`

Added after the review, so their numbers follow the last of part 7:

41. `the fee of a row has no transfer with an equal payment of another file, whether it equals the commission kept or is within the close percent, and that payment has no proposal from it`
42. `the tax of a row has no transfer with an equal payment of another file, and that payment has no proposal from it`
43. `with Commission of transaction disabled its fee has no transfer outside the row either`
44. `a payment equal to the fee of a row is paired with its real other side: by the time, as the only possible pair, and by the place`
45. `a fee of another row keeps its Conflict with an equal transfer`
46. `the delete of the operation of a row gives its fee and an equal payment, close in date too, their transfer`

### 6. Wizard and format editor

Owner: `tests/component/pages/TransactionsPage.test.tsx`.

35. `Set a value of Account in a step lists the accounts of the institution first, then those of Cash and of the crypto exchanges, and none of another bank or broker`
36. `Account of the file lists only the accounts of the institution`
37. `another institution on Format keeps an account of Cash or of an exchange set by a step, and empties one of the institution left`
38. `the list of steps names an account of another institution with its institution`

Owner: `tests/component/pages/StatementFormatsPage.test.tsx`.

39. `a format opened in the editor shows the account of an exchange its step sets, and Save keeps it`

### 7. End to end

Owner: `tests/e2e/app.spec.ts`.

40. `a bank statement whose second step writes to an exchange shows its transfer on Reconciliation, and Approve makes one transfer of both sides`

### 8. Docs, gallery, and version

- `docs/transactions.md`, `docs/statements.md`, `docs/balances.md`, and `docs/classification-rules.md` state the
  rules of the design.
- `docs/design/user-interface.md`: the accounts Set a value offers.
- The gallery shows a step with an account of an exchange.
- `CHANGELOG.md` and `package.json`: 0.85.0, Other Side Accounts.

Fixtures use invented accounts and amounts only.

Checks: typecheck, lint, all unit and component tests, `npm run test:seed`, the build, the hidden e2e, and
`tests/performance/classification-rules.large.test.ts` with the time before and after part 4.

## Out of scope

- Coverage given by a statement of another institution.
- Matching an other side with a transaction the file of the exchange also has.
- An account of another bank or of a broker set by a step.
- An other side account found by a card number or an account number.
- Pairing by the row a statement imported before: it is deleted and imported again.
- The speed of proposals on large imports.
