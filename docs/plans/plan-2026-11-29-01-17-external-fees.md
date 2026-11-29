# Plan: External Fees

Status: Approved (2026-11-29)

## Reference

[design-2026-11-29-00-48-external-fees.md](../design/design-2026-11-29-00-48-external-fees.md)

## Behaviors to test

The shared rules of External are tested once, on Taxes, in `tests/unit/record-accounts/`; one test proves
Commissions is wired.

### 1. External

1. a tax is added as External and lists `external` with no columns of an account; one that does not say so is not
   External → tests/unit/record-accounts/record-accounts.external.test.ts
2. an External tax with an account is rejected with `External record cannot have an account`, on `create` and on
   an `update` that sets an account alone; an update that sets the account and `external: false` together passes →
   tests/unit/record-accounts/record-accounts.external.test.ts
3. `batchUpdate` sets External on the selected records and is rejected when it sets an account on External ones
   without `external: false` → tests/unit/record-accounts/record-accounts.external.test.ts
4. the `account_id` filter gives the External records for `'external'`, the records without an account that are not
   External for `null`, both for the two together, and no External record for an id, an account type, or an
   institution → tests/unit/record-accounts/record-accounts.external.test.ts
5. sorting by account orders Unknown, External, then the accounts, and the reverse descending; records on one
   account keep the default order → tests/unit/record-accounts/record-accounts.external.test.ts
6. `batchValues` gives `external: true` for External records, `false` for records that are not, and no value for
   a selection of both → tests/unit/record-accounts/record-accounts.external.test.ts
7. a commission is added as External, rejects an account with it, and is found by the `'external'` filter →
   tests/unit/record-accounts/record-accounts.external.test.ts
8. an expense takes no `external` and its `account_id` filter no `'external'`: the suites of
   `tests/unit/record-accounts/` pass unchanged.

### 2. Taxes and Commissions

9. an External tax is a withholding tax whatever was sent, on `create`, `update`, `batchUpdate`, and `import`; a
   tax that stops being External keeps `withheld` → tests/unit/taxes/taxes.withheld.test.ts
10. an External commission of each type takes the institution its type takes, and none is required →
    tests/unit/commissions/commissions.account.test.ts

### 3. Files

11. an export of taxes writes `external` as `Yes` or `No` with empty account columns for an External tax, and is
    imported back as is; a blank cell, or no such column, is not External →
    tests/unit/record-accounts/record-accounts.external.test.ts
12. an import row that is External and names an account fails with `External record cannot have an account` →
    tests/unit/record-accounts/record-accounts.external.test.ts
13. an export of commissions writes `external` and is imported back as is →
    tests/unit/commissions/commissions.export.test.ts
14. the export of all data and its import into an empty database keep External taxes and commissions →
    tests/unit/data-transfer/data-transfer.test.ts
15. the seed files still load → tests/seed/seed-files.test.ts (existing, passes unchanged)

### 4. Refunds

16. without a search, the candidates of a tax return with an account are the taxes on that account, of Unknown,
    and External; the same for a refund of a commission → tests/unit/refunds/refunds.candidates.test.ts
17. `link` of a refund with an account to an External original leaves the original External and without an
    account; `link` of a refund of Unknown to it leaves the refund Unknown → tests/unit/refunds/refunds.account.test.ts
18. a linked refund does not take `external` from its original, and a change of it on the original is not written
    to its refunds → tests/unit/refunds/refunds.mirror.test.ts

### 5. Fees

19. `of` gives every item `external`, `false` for the hidden fee of a transfer → tests/unit/fees/fees.items.test.ts
20. without a search, an External commission is a candidate of an income on any account, and the income of the
    commission (`records`) → tests/unit/fees/fees.candidates.test.ts
21. an External tax of `400` is a candidate of an income of `600`, and a tax of `400` on an account is not; an
    External tax above the income is not → tests/unit/fees/fees.candidates.test.ts
22. the External fees already linked to an income count in the amount a candidate is measured against, only those
    in the currency of the income → tests/unit/fees/fees.candidates.test.ts
23. a small External commission comes first among the candidates by the whole amount of the record →
    tests/unit/fees/fees.candidates.test.ts
24. the percent of an income with an External commission, with an External tax, and with both and a commission on
    an account is against the amount plus the External fees: `2%`, `20%`, `22.5%` → tests/unit/fees/fees.percent.test.ts
25. the percent of a dividend with a tax withheld on its account, and with one of Unknown, stays against the
    amount of the dividend → tests/unit/fees/fees.percent.test.ts
26. an External fee below zero is in the sum and not in the whole amount; an External fee in another currency is
    brought into the chosen one at the rate of its own date → tests/unit/fees/fees.percent.test.ts
27. there is no percent when the whole amount is `0`: a reversed income of `-200` with an External tax of `200` →
    tests/unit/fees/fees.percent.test.ts
28. the percent of a transfer and of an investment with an External fee stays against the sent amount and the
    proceeds → tests/unit/fees/fees.percent.test.ts
29. the hidden fee of a transfer is lowered by its linked External commissions and taxes: a transfer of `1,000`
    that arrived as `980` with an External commission of `20` has no hidden fee and fees of `2%` →
    tests/unit/fees/fees.hidden.test.ts
30. a linked fee on an account, and an External fee below zero, do not change the hidden fee; an External fee in
    another currency is taken out at the rate of its own date, and without that rate there is no hidden fee →
    tests/unit/fees/fees.hidden.test.ts

### 6. Pages

31. the Account list of Taxes has Unknown, External, then the accounts; Add with External sends `external` and no
    account, Edit of an External tax shows External → tests/component/pages/TaxesPage.test.tsx
32. picking External checks Withholding Tax and disables it; picking an account enables it and leaves it checked →
    tests/component/pages/TaxesPage.test.tsx
33. the Account column and the details show External for an External tax and Unknown for one without an account →
    tests/component/pages/TaxesPage.test.tsx
34. the Account filter offers Unknown and External before the accounts and sends `'external'`; a change of
    Institution or Account Type keeps both chosen → tests/component/pages/TaxesPage.test.tsx
35. Bulk Update opens with External when every selected tax is External and with no account for a selection of
    Unknown and External; it sets External, and Withholding Tax is checked and disabled while the account of the
    update is External → tests/component/pages/TaxesPage.test.tsx
36. Commissions has External in the Account list, the column, and the filter, and with External offers every type,
    Broker among them → tests/component/pages/CommissionsPage.test.tsx
37. an External fee has the tag External in the Fees of a record, and any other fee has none →
    tests/component/data/FeesSection.test.tsx

## Out of scope

- External on Expenses, Incomes, and Dividends.
- A `withheld` flag on Commissions.
- A row of `accounts` for External, and External in Balances, Transfers, and the Accounts page.
- Mirroring `external` onto a refund.
- The whole amount in the percent and the candidates of a transfer and an investment.
- Reports of External fees.
