# Plan: Banks & Brokers

Status: Approved (2026-11-23)

## Reference

[design-2026-11-23-14-30-banks-and-brokers.md](../design/design-2026-11-23-14-30-banks-and-brokers.md)

## Release and work order

Release Banks & Brokers: branch `banks-and-brokers` from `main`, one pull request, version 0.20.0.

1. Port. The Institutions and Balances by institution items of pull request 24 are taken with their tests and feature
   docs, without Import statement; one migration, `0010_banks_and_brokers.sql`. One commit, `Institutions and balances
by institution`.
2. Cards. The user-interface.md parts of this release are taken from pull request 24: 1.6 Icon Reference, the menu, 5.7
   Balances, 5.8 Dividends, 5.11 Banks & Brokers, without Import statement. Same commit as the port.
3. Changes. The behaviors below, in order, each with the `tdd` skill; the changes without a behavior with the
   `refactor` skill. One commit per numbered change of the design.
4. Release. Feature docs follow the changed behavior (`document-feature`), then CHANGELOG, version, and the pull
   request.

Every commit ends green on `npm run typecheck`, `npm run lint`, `npm run check:circular`, `npm test`, and
`npm run test:seed`.

## Behaviors to test

Change 2: the broker message.

1. a broker with dividends cannot become a bank, and the message names only dividends →
   `tests/unit/institutions/institutions.references.test.ts` (existing test, new message).

Change 3: balance search in the list query.

2. search finds a balance by the name of its institution with a currency chosen and without one →
   `tests/unit/balances/balances.crud.test.ts`.
3. search by an institution name counts the found accounts in the total balance →
   `tests/unit/balances/balances.summary.test.ts`.
4. a selection by search and filter updates and deletes only the balances the list shows →
   `tests/unit/balances/balances.crud.test.ts`.

Change 4: sorting by institution name.

5. sorting by institution orders balances by institution name, Cash by its name, with a currency chosen and without
   one → `tests/unit/balances/balances.crud.test.ts`.
6. sorting dividends by broker orders them by the code of the broker →
   `tests/unit/dividends/dividends.fields.test.ts`.

Change 6: optional batch update.

7. a page without batch update shows no Update button for selected rows → `tests/component/pages/DataPage.test.tsx`.

Change 7: the Kind field.

8. a toggle field shows its label, marks a required field, and names its group by the label →
   `tests/component/base/ToggleGroup.test.tsx`.
9. the Add Institution dialog opens with Bank chosen and saves the chosen kind →
   `tests/component/pages/InstitutionsPage.test.tsx` (existing test, extended).

Change 10: a code for brokers only.

10. a bank stores no code, and a broker that becomes a bank loses its code →
    `tests/unit/institutions/institutions.crud.test.ts`.
11. a broker needs a code when added, when a bank becomes a broker, and when its code is cleared →
    `tests/unit/institutions/institutions.crud.test.ts`.
12. import does not read the code of a bank and fails a broker row without a code → `tests/unit/institutions/institutions.import.test.ts` (existing test,
    extended).
13. the Add Institution dialog shows a required Ticker Code only for a broker →
    `tests/component/pages/InstitutionsPage.test.tsx` (existing test, extended).

Change 11: the Accounts menu section.

14. Accounts shows Balances and Banks & Brokers → `tests/component/layout/App.test.tsx`.

Changes 1, 5, 8, and 9 change no behavior beyond the port and need no new test: existing tests keep passing.

## Out of scope

- Import statement, `statementFormats`, and row actions of a data page: the IBKR Import release.
- Institutions on commissions, fee types, tax year, category target: the Fees and Taxes release.
- Stocks, stock prices, investments, linked fees: later releases.
- Moving the rows of existing balances and dividends in the migration.
