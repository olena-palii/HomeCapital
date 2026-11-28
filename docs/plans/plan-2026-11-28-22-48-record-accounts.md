# Plan: Record Accounts

Status: Approved (2026-11-28)

## Reference

[design-2026-11-28-22-08-record-accounts.md](../design/design-2026-11-28-22-08-record-accounts.md)

## Behaviors to test

The shared rules are tested once, on Expenses, in `tests/unit/record-accounts/`; one test proves each of the five
tables is wired.

### 1. The account of a record

1. an expense is added with an account and lists it with the columns of the account; one added without an account
   lists none → tests/unit/record-accounts/record-accounts.crud.test.ts
2. `update` sets another account and an empty value clears it; an id of no account is rejected →
   tests/unit/record-accounts/record-accounts.crud.test.ts
3. a closed account is taken; a crypto account is rejected with `Expenses are not kept for crypto accounts` →
   tests/unit/record-accounts/record-accounts.crud.test.ts
4. a record on an account with a currency in another currency is rejected with `UAH Account is selected`, and an
   update that leaves it so also with `UAH Original Currency must be set`; a multi-currency account takes any
   currency → tests/unit/record-accounts/record-accounts.crud.test.ts
5. an income, a tax, a commission, and a dividend take an account, list its columns, and reject a crypto account
   under the name of their table → tests/unit/record-accounts/record-accounts.crud.test.ts
6. `batchUpdate` sets an account on the selected records and an empty value clears it; a crypto account is rejected
   and changes nothing → tests/unit/record-accounts/record-accounts.batch.test.ts
7. `batchUpdate` of an account with a currency skips the records in other currencies, changes the others, changes
   no currency, and counts the skipped in `otherCurrency` → tests/unit/record-accounts/record-accounts.batch.test.ts
8. `batchUpdate` of a currency skips the records whose account has another one and counts them; with the account
   and its currency set together every record is changed → tests/unit/record-accounts/record-accounts.batch.test.ts
9. the `account_id` filter limits records to the chosen accounts, and `null` to those of Unknown; `account_type`
   and `institution_id` limit them to the accounts that match → tests/unit/record-accounts/record-accounts.list.test.ts
10. `options('account_id')` gives the accounts of every record, each once, whatever the filters →
    tests/unit/record-accounts/record-accounts.list.test.ts
11. sorting by account orders by institution name, account name, and last four digits, Unknown first →
    tests/unit/record-accounts/record-accounts.list.test.ts
12. search finds a record by the name of its institution, the name of its account, and its last four digits →
    tests/unit/record-accounts/record-accounts.list.test.ts
13. balances behave as before on the shared module: the existing suites of `tests/unit/balances/` pass unchanged.

### 2. Commissions

14. a commission with an account has the institution of the account; a different institution sent with it is
    rejected with `Institution must be the institution of the account` →
    tests/unit/commissions/commissions.account.test.ts
15. ATM, Banking, and Unknown commissions take an account of a bank, of a broker, and of Cash →
    tests/unit/commissions/commissions.account.test.ts
16. a Broker commission takes an account of a broker only, also when a stored commission is changed to Broker or
    the account is set in bulk: otherwise `Institution must be a broker` →
    tests/unit/commissions/commissions.account.test.ts
17. a commission that loses its account keeps the institution its type takes and loses any other; without an
    account the institution rules stay → tests/unit/commissions/commissions.account.test.ts

### 3. Dividends

18. a dividend added with an account and no broker takes the broker of the account →
    tests/unit/dividends/dividends.account.test.ts
19. an account of another broker, or of a bank, is rejected with `Account must be an account of the broker` →
    tests/unit/dividends/dividends.account.test.ts
20. a change of the broker that leaves the account of another one is rejected, alone and in a batch; it passes
    when the same call sets an account of the new broker or clears it → tests/unit/dividends/dividends.account.test.ts

### 4. Files

21. an export of expenses writes `institution`, `account_type`, `account`, `last_four`, empty for Unknown, and is
    imported back with the same accounts → tests/unit/record-accounts/record-accounts.files.test.ts
22. an import row without any part of an account is stored with Unknown; a row whose account is not found, or
    matches several, fails with the reason of the lookup → tests/unit/record-accounts/record-accounts.files.test.ts
23. an import row in another currency than its account, or on a crypto account, fails with the reason →
    tests/unit/record-accounts/record-accounts.files.test.ts
24. a row that names an account is a duplicate only of a stored record on that account; a row that names none is a
    duplicate of a stored record on any account → tests/unit/record-accounts/record-accounts.files.test.ts
25. a commission row with `account` or `last_four` gets the account they name, read with its institution; a row
    with the institution alone is stored with it and Unknown → tests/unit/commissions/commissions.account.test.ts
26. a dividend row with `account` or `last_four` gets the account of its broker; a row with the broker alone is
    stored with Unknown → tests/unit/dividends/dividends.account.test.ts
27. an export of commissions and of dividends writes `account_type`, `account`, `last_four` next to `institution`
    and `broker`, and is imported back as is → tests/unit/commissions/commissions.export.test.ts,
    tests/unit/dividends/dividends.export.test.ts
28. the export of all data and its import into an empty database keep the accounts of the five tables →
    tests/unit/data-transfer/data-transfer.test.ts
29. the seed files still load → tests/seed/seed-files.test.ts (existing, passes unchanged)

### 5. Accounts

30. `relations` counts the records of the five tables with their original currencies, after balances and
    transfers → tests/unit/accounts/accounts.references.test.ts
31. an account that an expense, an income, a tax, a commission, or a dividend points at is kept by `delete` and
    `batchDelete` with the reason → tests/unit/accounts/accounts.references.test.ts
32. an account does not take a currency while a record of the five tables on it is in another one, and takes the
    one all of them have → tests/unit/accounts/accounts.references.test.ts
33. the institution of an account with related records is rejected in `update` and `batchUpdate` with
    `Accounts with related records cannot change the institution`; an account nothing points at moves →
    tests/unit/accounts/accounts.references.test.ts

### 6. Refunds

34. without a search, the candidates of a refund with an account are on that account or Unknown; a refund of
    Unknown is offered every account → tests/unit/refunds/refunds.candidates.test.ts
35. with a search, the candidates are of any account → tests/unit/refunds/refunds.candidates.test.ts
36. `link` gives the Unknown end the account of the other, from either end; two Unknown ends and two different
    accounts are linked and unchanged → tests/unit/refunds/refunds.account.test.ts
37. `link` of an end that cannot take the account, for its currency, is made and leaves it Unknown →
    tests/unit/refunds/refunds.account.test.ts
38. after linking, either end takes another account and the link stays; a change of the account of the original
    is not written to its refunds → tests/unit/refunds/refunds.account.test.ts

### 7. Fees

39. without a search, a commission with an account is a candidate of the incomes and dividends on that account or
    Unknown, of a transfer with that account on either side, and of every investment; the same from the fee
    (`records`) → tests/unit/fees/fees.candidates.test.ts
40. the same holds for a withholding tax; a fee of Unknown and a record of Unknown are not limited →
    tests/unit/fees/fees.candidates.test.ts
41. with a search, the account limits no candidate → tests/unit/fees/fees.candidates.test.ts
42. `link` takes a fee and a record of different accounts and changes neither → tests/unit/fees/fees.link.test.ts

### 8. Pages

43. a record page with `account` has the Account field first; Add opens it empty with `Select account` and saves
    Unknown, Edit of a record without an account shows Unknown; the list has Unknown, the active accounts, then
    the closed ones, and no crypto account → tests/component/pages/ExpensesPage.test.tsx
44. the table has the Account column after Date, showing the account or Unknown, and sorts by it; the details list
    the account → tests/component/pages/ExpensesPage.test.tsx
45. the filters Account (with Unknown), Institution, and Account Type are sent to the list →
    tests/component/pages/ExpensesPage.test.tsx
46. Bulk Update sets an account or Unknown, and after an update that skipped records an alert says how many were
    not changed for their currency → tests/component/pages/ExpensesPage.test.tsx
47. Incomes has the field, the column, and the filters; Taxes has the column after Date and Year → one test in
    tests/component/pages/IncomesPage.test.tsx and tests/component/pages/TaxesPage.test.tsx
48. Commissions has no Institution field in the form and in Bulk Update; Broker is not among the types while the
    account is not of a broker, picking such an account on a Broker commission sets Unknown, and with the account
    Unknown every type is offered → tests/component/pages/CommissionsPage.test.tsx
49. Commissions keeps its Institution filter and adds Account and Account Type →
    tests/component/pages/CommissionsPage.test.tsx
50. Dividends starts with Broker, then Account; the Account list has Unknown and the accounts of the picked broker,
    and picking another broker sets Unknown → tests/component/pages/DividendsPage.test.tsx
51. Bulk Update of Dividends offers the accounts of the broker it sets, or of the broker the selected dividends
    share → tests/component/pages/DividendsPage.test.tsx
52. the Accounts page lists the five tables among the related records →
    tests/component/pages/AccountsPage.test.tsx

## Out of scope

- An account on Investments.
- The skipping rule of Bulk Update on Balances: it keeps rejecting the whole update.
- Mirroring the account of a refund after linking.
- A limit by account in `FeeService.link` and `RefundService.link`.
- Reports by account.
