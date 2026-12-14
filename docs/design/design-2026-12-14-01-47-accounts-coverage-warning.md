# Design: Accounts Coverage Warning

Status: Approved (2026-12-14)

## Problem

Every operation of an account comes from its statements, so a statement that was not imported leaves the year
incomplete. Today this shows only on Balance Check. The page Accounts warns about it, so the user sees that data is
missing where the accounts are listed.

## Behavior

### When an account has the warning

An account has the warning when at least one day checked is in no period of its own statements. The days checked and
the statements that count are those of [Balance Check](../balances.md#coverage), with two differences:

- **The last day** is the end of the period of the selected year or the last day of the previous month, whichever is
  earlier. The month that is not over is not checked.
- **An account of Cash** is checked only when it has a statement of its own, in any year.

Today is 14 Dec 2026, the selected year is 2026:

| Account            | Own statements                 | Days checked    | Warning        |
| ------------------ | ------------------------------ | --------------- | -------------- |
| Fio - Main         | 1 Jan - 30 Nov                 | 1 Jan - 30 Nov  | no             |
| Fio - Savings      | 1 Jan - 31 Oct                 | 1 Jan - 30 Nov  | 1 Nov - 30 Nov |
| Monobank - Black   | 1 Jan - 31 Mar, 1 May - 30 Nov | 1 Jan - 30 Nov  | 1 Apr - 30 Apr |
| Revolut - New      | first one 10 Jun - 30 Nov      | 10 Jun - 30 Nov | no             |
| Wise - Old, closed | last one 1 Jan - 20 May        | 1 Jan - 20 May  | no             |
| Binance - Spot     | none, only rows of a bank file | 1 Jan - 30 Nov  | 1 Jan - 30 Nov |
| Cash - Wallet      | none                           | none            | no             |

What follows from the rules of Balance Check:

- The app stores no opening and no closing date of an account. An account starts on the earliest of the dates of its
  start balances and the first day of its first own statement; days before that are not checked. An account without
  both is checked from the first day of the period.
- A closed account is checked up to the last day of its last own statement, so it has the warning only for a gap
  before that day. A closed account without a statement has none.
- A statement of another institution, which only wrote the other side of its rows, covers nothing.
- A period without operations inside a statement is covered.
- The period of a year is that of the header: the first year of the data starts with the month of its first record.

**All years.** The header selects one year or All; there is no selection of several years. With All the days checked
run from the start of the account, or from its first transaction when it has no start, to the last day of the
previous month. An account with neither has no day to check, and no warning.

**In January** the current year has no finished month, so no account has the warning for it.

**Against Balance Check.** An account with the warning is always `Partly` or `None` there for the same year. The
reverse does not hold: Balance Check counts up to today and checks Cash, so it may say `Partly` or `None` for an
account without the warning.

### What it looks like

A warning icon stands after the name of the account, in the column Name: `StatusBadge` of the kind `warning`,
variant `ghost`, `compact`, with `TriangleAlert`. An account without the warning shows nothing there. The table gets
no new column, and sorting, filters, search, and the exported file do not change.

```
Institution   Name        Number       Currency  Status
Fio           Main        47••••3344   CZK       ● Active
Fio           Savings  ⚠  47••••9910   CZK       ● Active
                       ┌────────────────────────────┐
                       │ Not covered by statements: │
                       │ 1 Nov - 30 Nov             │
                       └────────────────────────────┘
```

- The tooltip says `Not covered by statements:`, then the gaps, oldest first, a line each. With more than three gaps
  it shows the first three and `and 2 more`. The dates carry the year only with All, as on Balance Check.
- The accessible name of the icon is `Not covered by statements`.
- Account Details shows Name as the table does, so the icon stands there too.

### Where a click leads

A click on the icon opens Balance Check filtered by the account, **with the year of the header kept**, so the user
sees the same gaps; the details of a row there show them on a bar. `Back to Accounts` returns, as after any link. The
click does not open the details of the account.

An account with no start balance, no transaction, and no written balance up to the last day of Balance Check has no
row there. Its icon has the tooltip only and is not a button.

### When it is worked out

With every load of the list: on opening the page, on a change of the year, the filters, the search, or the sort, and
after a write on the page. A change of the year keeps the page of rows, the filters, and the selection, as the
accounts do not depend on the year.

## Public interface

`BalanceCheckService` (in `electron/services/balance-checks.ts`), one method more:

- `gaps(period?: DateRange): AccountGaps[]`: the accounts with a day checked that no statement covers, by the rules
  above; `period` is the one of the selected year, none for all years. An account without a gap is not in the answer.

```ts
/** The days checked of an account that no statement of it covers. */
type AccountGaps = {
  account_id: number;
  /** Oldest first, never empty. */
  gaps: DateRange[];
  /** Whether Balance Check has a row of the account for the same period. */
  in_balance_check: boolean;
};
```

IPC: `balanceChecks: ['list', 'export', 'details', 'gaps']`.

`list`, `export`, and `details` of `BalanceCheckService` do not change.

## Data model

No change, no migration.

## Module shape

- `electron/services/balance-checks.ts`: `gaps` finds the stretches of every account with `stretchesChecked`, the
  function behind the coverage of `list` and `details`, and keeps those not covered. Only the last day and the rule
  of Cash are its own. No second calculation of coverage is written.
- `src/pages/AccountsPage.tsx`: takes the `period` of the selected year, as `BalancesPage` does. The `list` of its
  config asks `accounts.list` and `balanceChecks.gaps` together and puts the gaps on the rows. It passes no `scope` to
  `DataPage`, so a change of the year does not reset the page.
- `src/pages/balances/CoverageGapMark.tsx`: the icon with its tooltip, drawn from props alone.
- `src/pages/data/relations.ts`, `src/App.tsx`: `PageFilters` gets `keepYear`; `openWith` then leaves the year as it
  is. Every other link still switches to All.
- `src/gallery/pages/BalanceCheck.tsx`: the mark with one gap, with more than three, and without a click.
- Documents: `docs/accounts.md` (the warning; the rule that accounts do not depend on the year), `docs/balances.md`
  (Coverage: where else it shows), `docs/design/user-interface.md` (1.6, 5.12, and the links that keep the year),
  `electron/README.md`, `src/README.md`.

## Architecture map

None: no module and no dependency between modules is added.

## Boundaries

- `electron/README.md`: the coverage by statements is worked out only in `BalanceCheckService`. `AccountService`
  does not ask for it, as `BalanceCheckService` depends on `AccountService`; the page puts the two answers together.
- `electron/README.md`: what an account held is asked only of `AccountBalanceService`, in one read.
- `src/README.md`: `pages/accounts/` does not import `pages/balances/`; the page imports both.
- `tests/performance/balance-checks.large.test.ts`: `gaps` answers within the limit of `list`, 200 ms.

## Not in this release

Reminders to import a statement, a warning for a difference of balances, a filter or a column of coverage on
Accounts, changes of Balance Check and of the reports.
