# Accounts and Cards: storage, services, files, statements, and pages

Status: Approved (2026-12-07)

## Reference

[Design](../design/design-2026-12-07-19-38-accounts-and-cards.md).

## Behaviors to test

Built in this order. Each part ends in a commit on the branch `accounts-and-cards`. One migration for the whole
release, regenerated inside the branch. The tests of identifiers, of the type of an account, and of the last four
digits of an account are replaced: `tests/unit/accounts/accounts.identifiers.test.ts` is removed, and the tests that
set `type` or `last_four` on an account set its numbers or make a card.

### 1. Numbers of an account

Owner: `tests/unit/accounts/accounts.numbers.test.ts` (new), unless named.

1. `an account keeps its account number and IBAN as typed, and one created without them has none`
2. `an update sets a number, and an empty value clears it`
3. `an IBAN that is not 2 letters, 2 digits, and 11 to 30 letters or digits is refused on iban`
4. `an account number another account of the institution has is refused on account_number, ignoring case, spaces,
and the part after "/"`
5. `an IBAN another account of the institution has is refused on iban`
6. `the same numbers are allowed in another institution`
7. `accounts of one institution with one name differ by their shown number, and are the same without numbers` →
   `tests/unit/accounts/accounts.crud.test.ts`
8. `the label of an account shows its currency and its shortened account number, else IBAN` →
   `tests/unit/accounts/accounts.crud.test.ts`
9. `an account of Cash has no numbers, whatever is sent, and loses them when moved to Cash` →
   `tests/unit/accounts/accounts.cash.test.ts`
10. `list searches and sorts by the numbers, and filters by institution and status` →
    `tests/unit/accounts/accounts.crud.test.ts`
11. `a batch update takes institution, name, currency, and status only` → `tests/unit/accounts/accounts.crud.test.ts`
12. `import and export of accounts read and write account_number and iban, and not type or last_four` →
    `tests/unit/accounts/accounts.import.test.ts`
13. `the migration adds account_number, iban, and cards, and removes type, last_four, and account_identifiers` →
    `tests/unit/db/migrator.test.ts`

### 2. Cards

Owner: `tests/unit/cards/cards.crud.test.ts` (new), unless named.

14. `a card keeps its account, name, currency, last four digits, and status, and is listed with its institution and
account`
15. `a card needs an account, a name, and four digits`
16. `a card of an account of Cash is refused`
17. `a card of an account with a currency has that currency; a card of a multi-currency account has any`
18. `cards of one account with one name differ by their last four digits; cards of one institution may share them`
19. `list searches by name, digits, account, and institution, and filters by institution, account, and status`
20. `a batch update takes account, currency, and status, with the rule of the currency`
21. `the cards of an account are listed active first`
22. `choices list active cards before closed ones, with their label`
23. `an account with cards in other currencies does not take a currency` →
    `tests/unit/accounts/accounts.references.test.ts`
24. `an account with cards does not move to Cash` → `tests/unit/accounts/accounts.cash.test.ts`
25. `deleting an account deletes its cards` → `tests/unit/accounts/accounts.references.test.ts`
26. `import and export of cards name the account by institution, name, and number` →
    `tests/unit/cards/cards.import.test.ts`
27. `Export All writes cards.csv and the numbers in accounts.csv, and Import All reads them` →
    `tests/unit/data-transfer/data-transfer.test.ts`
28. `the methods of cards are reached through IPC` → `tests/unit/ipc/handlers.test.ts`

### 3. An account named in a file

29. `a row names an account by its name, by its number, or by both, within the institution when it is given` →
    `tests/unit/accounts/accounts.lookup.test.ts`
30. `a number names an account by the whole number, then without the part after "/", then by its last four digits` →
    `tests/unit/accounts/accounts.lookup.test.ts`
31. `of several accounts a row names, the only active one is taken; otherwise the row fails with the reason` →
    `tests/unit/accounts/accounts.lookup.test.ts`
32. `files of records read and write Institution, Account Name, and Account Number` →
    `tests/unit/record-accounts/record-accounts.files.test.ts`
33. `files of balances read and write the account by Institution, Account Name, and Account Number` →
    `tests/unit/balances/balances.import.test.ts`
34. `files of transfers name the from and to accounts by Institution, Account Name, and Account Number` →
    `tests/unit/transfers/transfers.import.test.ts`
35. `a formats file names the account by its name and its shown number` →
    `tests/unit/statement-formats/statement-formats.file.test.ts`

### 4. Account of a statement row

Owner: `tests/unit/transactions/transactions.accounts.test.ts`.

36. `a card number names the account of the card whose last four digits end it, closed cards included`
37. `of several cards with those digits, the only active one is taken; otherwise the row fails with Several cards end
with 0411`
38. `a card number no card has fails its row with Card "..." not found, and the row does not fall back`
39. `a card number with fewer than four digits fails with Card number needs four digits`
40. `an account number names the account by its account number or IBAN: the whole number, then without the part after
"/", then by its last four digits`
41. `an account number no account has fails its row with Account "..." not found, and nothing is created`
42. `a step's account comes before a card number, a card number before an account number, an account number before
the account of the file`
43. `a format maps Card Number, and a format without any account field still needs the account of the file` →
    `tests/unit/statement-formats/statement-formats.crud.test.ts`
44. `a sample statement finds its accounts by card and by account number` →
    `tests/unit/statement-formats/statement-formats.samples.test.ts`

### 5. Pages

45. `the table shows Number shortened, and Account Number and IBAN hidden until ticked` →
    `tests/component/pages/AccountsPage.test.tsx`
46. `Add and Edit have Account Number and IBAN, not shown for Cash, and show the service message under the field` →
    `tests/component/pages/AccountsPage.test.tsx`
47. `the filters are Institution and Status, and Bulk Update offers no numbers` →
    `tests/component/pages/AccountsPage.test.tsx`
48. `Account Details lists the cards of the account, active first, and a card opens Cards filtered by the account` →
    `tests/component/pages/AccountsPage.test.tsx`
49. `the table of cards shows Institution, Name, Number, Currency, Account, and Status` →
    `tests/component/pages/CardsPage.test.tsx` (new)
50. `Add of a card lists the accounts of every institution but Cash and offers Multi-currency` →
    `tests/component/pages/CardsPage.test.tsx`
51. `Account of the card details opens Accounts filtered by the account` → `tests/component/pages/CardsPage.test.tsx`
52. `the menu opens Cards under Accounts` → `tests/component/layout/App.test.tsx`
53. `Format has Account and Card side by side, without the institution in their options` →
    `tests/component/data/StatementWizard.test.tsx`
54. `a picked card sets Account to its account, and another account or From the rows clears the card` →
    `tests/component/data/StatementWizard.test.tsx`
55. `Map offers Card Number in the section Account` → `tests/component/pages/TransactionsPage.test.tsx`
56. `the question about unknown account numbers is gone, and Result has no accounts created` →
    `tests/component/pages/TransactionsPage.test.tsx`
57. `the editor of a format has Account and Card, and saves the account` →
    `tests/component/pages/StatementFormatsPage.test.tsx`
58. `the pages of records and Balances have no Account Type filter, and their import sets the account by Institution,
Account Name, and Account Number` → `tests/component/pages/ExpensesPage.test.tsx`

No tests:

- `electron/services/services.ts`, the removal of `account-store.ts` and `accountIdentifiers.ts`: covered by every
  suite of accounts.
- The new label on the other pages: their fixtures change; the label is owned by behavior 8.
- The gallery: its account fixtures change.
- `docs/architecture/grand-capital.c4`: the group Accounts names `cards`.
- `docs/accounts.md`, new `docs/cards.md`, `docs/transactions.md`, `docs/import.md`, `docs/design/user-interface.md`,
  `electron/README.md`.
- The changelog and the version.

## Out of scope

- The counterparty account of a transfer.
- Removing the imports of the pages of records.
- The card a transaction came through, kept on the transaction, and filters by card.
- A check of the IBAN checksum.
- Creating accounts or cards for unknown numbers.
