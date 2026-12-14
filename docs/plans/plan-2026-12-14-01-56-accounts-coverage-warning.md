# Plan: Accounts Coverage Warning

Status: Approved (2026-12-14)

## Reference

[design-2026-12-14-01-47-accounts-coverage-warning.md](../design/design-2026-12-14-01-47-accounts-coverage-warning.md)

No migration. Each part is its own commit and leaves the app working.

## Behaviors to test

The clock of the service tests says 2026-03-15, so the last finished month is February 2026.

### 1. The gaps of the accounts

Owner: `tests/unit/balance-checks/balance-checks.gaps.test.ts` (new).

1. `an account with a month of the year that no statement covers has that month as its gap`
2. `an account whose statements cover the whole year is not in the answer`
3. `several gaps of an account come oldest first`
4. `the current year is checked up to the end of the previous month: statements up to February 28 leave no gap, statements up to January 31 leave February`
5. `in January the current year has no day to check, and the year before is checked whole`
6. `a bank account without statements has the whole period as its gap, and so has an account of an exchange that only a bank statement wrote on`
7. `an account of Cash without a statement of its own has no gap, and one with a statement has the days after it as a gap`
8. `a closed account has a gap only before the last day of its last statement`
9. `without a period the days run from the start of each account to the end of the previous month`
10. `an account without a start balance, a transaction, and a written balance is told to have no row in Balance Check; one whose only transaction is of this month has a row`

The start of an account, meeting and overlapping periods, undone imports, and changed periods stay with
`balance-checks.coverage.test.ts`: `gaps` uses the same function.

Owner: `tests/unit/ipc/handlers.test.ts`.

11. the list of channels has `balanceChecks:gaps`

Owner: `tests/performance/balance-checks.large.test.ts`.

12. `gaps of a year and of all years answer quickly`

### 2. The icon

Owner: `tests/component/pages/AccountsPage.test.tsx`.

13. `an account with a gap has the icon Not covered by statements after its name, and an account without one has none`
14. `the tooltip of the icon lists the gaps without the year, the first three and how many more; with all years the dates have the year`
15. `a click on the icon asks for Balance Check of the account with the year kept, and does not open Account Details`
16. `the icon of an account without a row in Balance Check is not a button`
17. `another year loads the gaps again and keeps the page of rows and the selection`
18. `a write on the page loads the gaps again`

Owner: `tests/component/layout/App.test.tsx`.

19. `the icon of an account opens Balance Check with the year of the header and the filter of the account, and Back to Accounts returns`

The existing tests of links that switch the year to All do not change.

### 3. Docs, gallery, and version

- The gallery page Balance Check shows the mark with one gap, with five gaps, and without a click.
- `docs/accounts.md`: the section on the warning, and the rule that accounts do not depend on the year names it as the
  one exception.
- `docs/balances.md`: Coverage says that Accounts warns about the gaps, and how its last day and Cash differ.
- `docs/design/user-interface.md`: 1.6 (`TriangleAlert`), 5.12 (the icon, the Year row), and the link that keeps the
  year in Details Panel.
- `electron/README.md` and `src/README.md`: `gaps` of `BalanceCheckService`, `CoverageGapMark.tsx`.
- `CHANGELOG.md` and `package.json`: Accounts Coverage Warning, with the version set at release.

Fixtures use invented accounts and amounts only.

Checks: the focused tests above while working; then typecheck, lint, all unit and component tests, the performance test
of Balance Check, the build, and the hidden e2e, when no other session runs its own.

## Out of scope

- Reminders to import a statement.
- A warning for a difference of balances.
- A filter or a column of coverage on Accounts.
- Changes of Balance Check and of the reports.
