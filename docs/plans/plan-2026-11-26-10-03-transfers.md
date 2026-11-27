# Plan: Transfers

Status: Approved (2026-11-26)

## Reference

[design-2026-11-26-01-17-transfers.md](../design/design-2026-11-26-01-17-transfers.md)

## Behaviors to test

The service of all data is `DataTransferService` in `data-transfer.ts`, behind `window.api.dataTransfer`, with its
tests in `tests/unit/data-transfer/`.

### A transfer

1. adds a transfer with both sides and gives it back with type `transfer` and every value of each side →
   tests/unit/transfers/transfers.crud.test.ts
2. a transfer with only an outgoing side, or only an incoming side, is added; one with no side is rejected with
   `A transfer needs at least one side` → tests/unit/transfers/transfers.crud.test.ts
3. a side without its account, date, amount, or currency is rejected under that field (`From account is required`,
   `Received amount is required`); an amount of 0 or less with `... must be greater than 0` →
   tests/unit/transfers/transfers.fields.test.ts
4. a type other than `transfer`, `atm`, `fx` is rejected with
   `Invalid type: <value>. Expected format: transfer | atm | fx` → tests/unit/transfers/transfers.fields.test.ts
5. a received date before the sent date is rejected with `Received date cannot be before the sent date`, and in
   one currency a received amount above the sent one with `Received amount cannot be greater than the sent amount`
   → tests/unit/transfers/transfers.fields.test.ts
6. the same account on both sides is rejected with `From and to accounts are the same`, and accepted when the two
   currencies differ → tests/unit/transfers/transfers.fields.test.ts
7. a side whose account has a currency rejects another currency with `<CCY> Account is selected`, under the
   currency of that side → tests/unit/transfers/transfers.fields.test.ts
8. an ATM transfer with both sides takes one account of Cash and one that is not; two accounts of Cash are rejected
   with `An ATM transfer needs a bank account on one side`, two that are not with
   `An ATM transfer cannot have two bank accounts`, each under no field; with one side any account is taken →
   tests/unit/transfers/transfers.fields.test.ts
9. update changes the given fields only, adds a side whose fields are given, removes a side whose fields are all
   sent as none, and keeps the rules above for the result → tests/unit/transfers/transfers.crud.test.ts
10. each side is kept converted into each default currency by its own date, amount, and currency, and a change of
    one of them updates it → tests/unit/transfers/transfers.crud.test.ts
11. delete and batch delete remove transfers with their sides → tests/unit/transfers/transfers.crud.test.ts
12. bulk update changes the type, the from account, and the to account of every selected transfer it can, keeps a
    transfer without that side or whose result breaks a rule as it was, and answers how many were updated and how
    many rejected; any other field is rejected → tests/unit/transfers/transfers.crud.test.ts

### List

13. a row has the values of both sides, `date` as the sent date or the received date when nothing was sent, and
    both accounts as text; a side that does not exist is empty → tests/unit/transfers/transfers.list.test.ts
14. a date range keeps a transfer whose sent date or received date is in it →
    tests/unit/transfers/transfers.list.test.ts
15. filters by type, by account on either side, and by currency of either side →
    tests/unit/transfers/transfers.list.test.ts
16. `sides: 'both'` gives the transfers with two sides, `sides: 'one'` those with one →
    tests/unit/transfers/transfers.list.test.ts
17. search finds by the dates, the amounts, and the descriptions of both sides →
    tests/unit/transfers/transfers.list.test.ts
18. with a currency, a row has each amount converted and its rate match, and sorting by Sent or Received follows the
    converted amounts → tests/unit/transfers/transfers.list.test.ts
19. the summary has `sent` over the outgoing sides whose sent date is in the date range and `received` over the
    incoming sides whose received date is in it, each with its sum, its count, and its unconverted count; a
    transfer sent in the range and received after it counts in `sent` only →
    tests/unit/transfers/transfers.list.test.ts

### Merge and split

20. candidates of a transfer with only an outgoing side are the transfers with only an incoming side received from
    its sent date to 10 days after; of one with only an incoming side, those with only an outgoing side from 10
    days before to its date → tests/unit/transfers/transfers.merge.test.ts
21. candidates are within 10% of the amount, never received above sent or on the same account in one currency,
    closest amount first, then closest date; in another currency they are compared by the stored rate of their date and carry the amount in
    the currency of the transfer → tests/unit/transfers/transfers.merge.test.ts
22. candidates with `search` also give matching transfers outside the 10 days and the 10%; a transfer with both
    sides has none → tests/unit/transfers/transfers.merge.test.ts
23. merge keeps the record with the earlier date, the smaller id on equal dates, deletes the other, and the kept
    one has both sides, each with its account, date, amount, currency, and description, in either order of the ids
    → tests/unit/transfers/transfers.merge.test.ts
24. merge makes an `atm` of an account of Cash and another one, else an `fx` when the currencies differ, else a
    `transfer` →
    tests/unit/transfers/transfers.merge.test.ts
25. merge rejects two transfers of the same side, a transfer with both sides, the transfer itself, an unknown id,
    and a result that breaks a rule of a transfer (an incoming side dated before the outgoing one), and changes
    nothing → tests/unit/transfers/transfers.merge.test.ts
26. split moves the incoming side to a new transfer of the same type; a transfer with one side is rejected with
    `Transfer has one side` → tests/unit/transfers/transfers.merge.test.ts
27. a merge that is split gives the two transfers back as they were, descriptions too →
    tests/unit/transfers/transfers.merge.test.ts

### Export and import

28. export writes the type, the four parts of each account, the values of each side, and the converted amounts
    under the columns of the design → tests/unit/transfers/transfers.export.test.ts
29. an exported file imports back into an empty table as the same transfers →
    tests/unit/transfers/transfers.import.test.ts
30. a row has a side when any cell of that side is not blank, and the side then needs its account, date, amount,
    and currency; a row with no side fails with `A transfer needs at least one side` →
    tests/unit/transfers/transfers.import.test.ts
31. a row finds the account of each side by any part that names one stored account →
    tests/unit/transfers/transfers.import.test.ts
32. a side that names no account, or several, fails the row with the message of the lookup for its role, each side
    with its own message, and nothing is added → tests/unit/transfers/transfers.import.test.ts
33. a row already stored is a duplicate, also when it names its accounts by other parts; identical rows of one file
    are counted → tests/unit/transfers/transfers.import.test.ts
34. the import fields are the exported columns except `sent_converted`, `received_converted`, and `currency`, all
    optional → tests/unit/transfers/transfers.import.test.ts

### Other services

35. an account with a transfer on either side is kept on delete and lists its transfers among its related records,
    a transfer with the account on both sides once → tests/unit/accounts/accounts.references.test.ts
36. the years include the years of the sent and the received dates → tests/unit/years/years.list.test.ts
37. an exported folder has `transfers.csv` and imports back into an empty database with the same transfers →
    tests/unit/data-transfer/data-transfer.test.ts

### Page

38. Transfers is in the menu section Accounts after Balances and opens the page →
    tests/component/layout/App.test.tsx
39. shows the columns Date, Type, From, To, Sent, Received, Description; Sent and Received as the amount with its
    code, the date of the side when it is not the date of the row, and the converted amounts with the amounts
    toggle on → tests/component/pages/TransfersPage.test.tsx
40. shows the blocks Total Sent with "{N} outgoing transfers" and Total Received with "{N} incoming transfers" →
    tests/component/pages/TransfersPage.test.tsx
41. the filters Type, Accounts, Sides, and Currency send their values →
    tests/component/pages/TransfersPage.test.tsx
42. Add opens with Both sides, type Transfer, and both cards; Sent only and Received only leave one card with its
    warning box, and Save sends that side only → tests/component/pages/TransferDialog.test.tsx
43. the received amount, date, and description follow the sent ones until changed; Edit opens the fields of the
    recipient and Sync copies the sender back →
    tests/component/pages/TransferDialog.test.tsx
44. an account with a currency sets the currency of its card; the type becomes ATM for an account of Cash with
    another account, FX for two currencies, Transfer otherwise, with "Auto-detected"; for ATM the received date is
    the sent date and cannot be changed → tests/component/pages/TransferDialog.test.tsx
45. between the cards shows the rate of two currencies and turns it over on a click, `Diff` with its sign for two
    amounts of one currency, and "1:1 transfer" otherwise; Swap exchanges the accounts, the currencies, and the
    amounts → tests/component/pages/TransferDialog.test.tsx
46. an issue of a field shows under that field, and an issue of the whole transfer in the message box; Edit opens
    with the sides and the values of the transfer → tests/component/pages/TransferDialog.test.tsx
47. bulk update offers Type, From Account, and To Account, and shows "Cannot Update" with the count when some
    transfers were kept → tests/component/pages/TransfersPage.test.tsx
48. details of a transfer with one side show "Other Side" with the candidates and "No matching transfers"; the
    dialog of its button searches by text; Merge merges and reloads the table →
    tests/component/pages/TransfersPage.test.tsx
49. details of a transfer with both sides open the dialog Split Transfer, which asks to confirm, splits, and
    reloads the table → tests/component/pages/TransfersPage.test.tsx
50. the import wizard asks for at least one field of the accounts, of the dates, of the amounts, and of the
    currencies → tests/component/pages/TransfersPage.test.tsx
51. Accounts lists transfers among the related records and opens Transfers with the Accounts filter set →
    tests/component/pages/AccountsPage.test.tsx

### Docs, in the commits of the behaviors they describe

- `docs/transfers.md`; `docs/accounts.md`, `docs/data-storage.md`, `docs/import.md`, `docs/design/user-interface.md`
  (the Transfers page, its dialog, Cannot Update), `electron/README.md`.
- The gallery gets the cards of the dialog and the candidates of the details panel.
- Version and changelog at the end, with the update-changelog skill.

## Out of scope

- Crypto currencies, the type Crypto, and the page Crypto Currencies.
- Linked Fees, and the hidden fee of a conversion.
- A bank statement with the payments and the receipts in two columns, Debit and Credit, in one run.
- Merging imported transfers automatically.
- A side without an account.
