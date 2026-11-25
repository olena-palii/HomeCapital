# Plan: Fees and Taxes

Status: Approved (2026-11-24)

## Reference

[design-2026-11-24-21-06-fees-and-taxes.md](../design/design-2026-11-24-21-06-fees-and-taxes.md)

## Release and work order

Release Fees and Taxes: branch `fees-and-taxes` from `main`, one pull request, version 0.23.0.

1. Port. The items Fee types, Tax year and income tax rate, Commission institution, and Category target of pull
   request 24 are taken with their tests and feature docs, and fitted to `main`: accounts, the details panel, common
   values of Bulk Update, expense subscriptions. One migration, `0013_fees_and_taxes.sql`. One commit per item, in
   that order.
2. Cards. The user-interface.md parts of this release are taken from pull request 24: 5.1 Expenses, 5.2 Categories,
   5.6 Income Categories, 5.9 Taxes, 5.10 Commissions, 5.11 Banks & Brokers. Each goes with the commit of its item.
3. Changes. The behaviors below, in order, each with the `tdd` skill. One commit per numbered change of the design.
4. Release. Feature docs follow the changed behavior (`document-feature`), then review, a check in the running app,
   CHANGELOG, version, and the pull request.

Every commit ends green on `npm run typecheck`, `npm run lint`, `npm run check:circular`, `npm test`, and
`npm run test:seed`.

## Behaviors to test

The port brings the tests of pull request 24 for its four items (behaviors 1-9, 31-39, 53-68 of its plan). They are
not listed again; a ported test that names a Bulk Update start or a default changed since is brought in line with
`main`.

Change 1: one migration.

1. a database of version 0.22.0 keeps its taxes and commissions: `other` becomes `unknown`, a commission of type
   `investment` becomes `broker` and an investment; categories get the target `expenses` →
   `tests/unit/db/migrator.test.ts` (ported test, extended).

Change 2: `tax_year` as a column.

2. a tax has its `tax_year` when it is read alone and when listed without a currency chosen →
   `tests/unit/taxes/taxes.fields.test.ts`.
3. changing the year or the date of a tax changes its `tax_year` → `tests/unit/taxes/taxes.fields.test.ts`.
4. `tax_year` cannot be sent: create, update, and import ignore it, and batch update rejects it →
   `tests/unit/taxes/taxes.fields.test.ts`.
5. by tax year, batch update, batch delete, and export with a filter selection touch the taxes the list shows, and
   only them → `tests/unit/taxes/taxes.fields.test.ts`.
6. by tax year, a range that is open on one side selects the tax years from or up to its bound; a range of one month
   selects by date → `tests/unit/taxes/taxes.fields.test.ts`.

Change 3: the institution of a commission in the list.

7. listed commissions carry the name and the kind of their institution, and none without one →
   `tests/unit/commissions/commissions.fields.test.ts`.
8. sorting by institution orders commissions by the name of the institution, with a currency chosen and without
   one → `tests/unit/commissions/commissions.fields.test.ts`.

Change 4: the shared institution option.

9. the Institution column shows the kind icon and the name; the Institution field lists each institution with its
   kind icon → `tests/component/pages/CommissionsPage.test.tsx`.

Change 5: kept kinds.

10. a broker with a broker commission cannot become a bank:
    `IBKR has dividends or broker commissions, so it must stay a broker.` →
    `tests/unit/institutions/institutions.references.test.ts`.
11. a bank with an ATM or a banking commission cannot become a broker:
    `Monobank has ATM or banking commissions, so it must stay a bank.` →
    `tests/unit/institutions/institutions.references.test.ts` (ported test, new message).
12. an institution with commissions cannot be deleted, alone and in a batch →
    `tests/unit/institutions/institutions.references.test.ts`.

Change 6: Bulk Update starts.

13. `batchValues` of commissions answers the type and the investment flag they share →
    `tests/unit/commissions/commissions.fields.test.ts`.
14. Commissions: Type starts with what the selected commissions share and empty when they differ; Investment keeps
    its default when they differ → `tests/component/pages/CommissionsPage.test.tsx`.
15. Bulk Update of commissions that are all Broker shows Investment ticked and disabled →
    `tests/component/pages/CommissionsPage.test.tsx`.

Change 7: details and related records.

16. the related records of an institution list its commissions between its accounts and its dividends, with their
    count and original currencies → `tests/unit/institutions/institutions.references.test.ts`.
17. the Institutions filter keeps the commissions of the chosen institutions; its options are the institutions of
    every commission → `tests/unit/commissions/commissions.fields.test.ts`.
18. the link of the commissions of an institution opens Commissions filtered by that institution →
    `tests/component/pages/InstitutionsPage.test.tsx`.
19. Commission Details show Type, Investment, and Institution → `tests/component/pages/CommissionsPage.test.tsx`.
20. Tax Details show Year: the year of the tax, or the year of its date →
    `tests/component/pages/TaxesPage.test.tsx`.
21. Category Details show Target; Income Category Details show Tax % →
    `tests/component/pages/CategoriesPage.test.tsx`, `tests/component/pages/IncomeCategoriesPage.test.tsx`.

Subscriptions, from the fit to `main`:

22. an expense marked as a subscription moves to Taxes like any other; the tax keeps its date, amount, currency, and
    description → `tests/unit/expenses/expenses.target.test.ts`.

## Out of scope

- Linked fees of investments and dividends, and `investment_id` / `dividend_id`: the Investments release.
- Stocks, stock prices, investments, statement import: later releases.
- A report that computes with `Tax %`.
- The header year list by tax year: it follows the dates of the records.
- Setting the institution of many commissions in Bulk Update.
- A commission that points at an account.
