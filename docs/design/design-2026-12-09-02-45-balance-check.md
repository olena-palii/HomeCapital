# Design: Balance Check

Status: Approved (2026-12-09)

## Problem

The balance of an account is typed by hand today, and the reports read what was typed. With statements imported,
the balance of an account follows from its transactions, and what the user writes down becomes a check: whether the
transactions add up to what the bank shows, and whether the statements cover the whole year.

## Behavior

### The balance of an account

The balance of an account in a currency on a day is its start balance of that currency plus the amounts of its
transactions of that currency, from the date of the start balance up to and including the day.

- The dates are dates of the bank: `bank_date` of a transaction, the date of a start balance, the date of a written
  balance.
- A start balance is what the account held before the first operation of its date, so the transactions of that date
  count. Transactions before that date do not count.
- An account without a start balance of a currency starts at 0 in it, and all its transactions of that currency
  count.
- Before the date of its start balance an account holds 0 in that currency.
- An ignored transaction counts: Ignore is about records, the money still moved.
- A commission is its own transaction and is in the sum; the commission kept on an operation is not added.
- The balance after of the bank (`bank_balance_after`) is not used.

Example: a start balance of 10 000.00 UAH on 2026-01-01 and transactions of -2 400.00 on 2026-01-01 and +50.00 on
2026-03-15 give 7 600.00 on 2026-01-31 and 7 650.00 on 2026-03-31.

### Reports

Every report reads what an account held on a day from `AccountBalanceService`, as today; the service now answers by
the rule above and no longer reads the written balances.

- An account and currency is in the answer of a day when it has a start balance dated on or before the day, or a
  transaction on or before the day.
- The date of an item is the date of its last transaction on or before the day; the date of its start balance when
  it has none.
- The amount is converted at the rate of the day asked, as today; an item without a rate counts as 0 and is named
  as unconverted, once per account and currency.

### The page Balance Check

The page Balances is renamed Balance Check and moves to the section Statements, after Reconciliation. A row is an
account and a currency.

```
Account         Currency  Balance    Last transaction  Written    Written on   On that day  Difference  Coverage
Monobank Black  UAH       47 350.00  28 Dec 2026       47 000.00  20 Dec 2026  47 150.00      150.00    Covered
Revolut Main    EUR        1 250.00  30 Dec 2026        1 250.00  31 Dec 2026   1 250.00        0.00    Partly
Revolut Main    USD          310.40  02 Nov 2026                                                         Partly
Cash Wallet     UAH        2 100.00  15 Dec 2026        1 900.00  31 Dec 2026   2 100.00      200.00    None
```

**The last day.** The selected year gives the last day of the count: the end of its period, or today when the
period ends later. With all years selected the last day is today. Nothing after the last day is read.

**Rows.** An account and a currency are a row when, up to the last day, the account has a start balance, a
transaction, or a written balance in that currency. Closed accounts are rows by the same rule.

| Column           | Value                                                                             |
| ---------------- | --------------------------------------------------------------------------------- |
| Account          | the institution and the account, as on the other pages                            |
| Currency         | the currency of the row                                                           |
| Balance          | the balance on the last day                                                       |
| Last transaction | the date of the last transaction of the row up to the last day; empty without one |
| Written          | the written balances of the latest date that has one, up to the last day, summed  |
| Written on       | that date                                                                         |
| On that day      | the balance on the date of Written on                                             |
| Difference       | On that day less Written, at two decimals; a positive one with `+`                |
| Coverage         | `Covered`, `Partly`, or `None`; the same for every row of an account              |

- A row without a written balance has Written, Written on, On that day, and Difference empty.
- A Difference other than 0.00 is shown in the warning color.
- The amounts are in the currency of the row; the page has no converted amounts and no total.
- Sorted by the name of the institution, the name of the account, then the currency. Every column sorts, and the
  columns can be hidden as on the other pages.
- Filters: institution, account, status of the account, coverage, and `With a difference`. Search matches the name
  of the account, its account number, its IBAN, and the name of its institution.
- Export gives the rows as the table shows them.
- The page has no Add, no selection, no Bulk Update, and no Import: balances are written and deleted in the
  details of a row.

### Coverage

A statement covers its account over its period, so a month without operations inside the period is covered. The
periods are of the account, not of a currency.

- **The days checked** run from the first day of the period of the selected year to the last day. When the account
  starts later, they run from its start: the earliest of the dates of its start balances and the first day of its
  first statement. With all years selected they run from the start of the account; an account without a start
  runs from its first transaction.
- A closed account is checked up to the last day of its last statement.
- `Covered`: every day checked lies in the period of a statement of the account. `Partly`: some of them.
  `None`: none of them.
- An account with no day to check (it starts after the last day, or it is closed and has no statement) has no
  coverage, and the cell is empty.

### Details of a row

The details panel `Balance Check Details` carries the coverage as its badge and shows the institution, the account,
its status, the currency, the balance, the date of the last transaction, and, when the row has a written balance,
Written, Written on, On that day, and Difference. Two sections follow.

**Coverage.** The heading names the year (`Coverage 2026`; `Coverage` with all years) and carries the status. A bar
shows the days checked as stretches in proportion to their days, a covered stretch and a gap in their own colors; a
stretch of the bar tells its dates, its status, and its number of days. Under the bar: how many of the days checked
are covered, and the number of gaps when there is one. Then the stretches, oldest first: a covered stretch has the
link `Statements`, which names the files of its statements and opens the page Statements on the imports of the
stretch; a gap says `Gap`. The dates carry the year only with all years selected.

```
COVERAGE 2026                                  Partly
[==========|-|====================|----------]
259 / 365 days covered                         2 gaps
1 Jan - 31 Mar                           Statements ↗
1 Apr - 14 Apr                                    Gap
15 Apr - 30 Sep                          Statements ↗
1 Oct - 31 Dec                                    Gap
```

A row without coverage says `No days to check in this period.`

**Written balances.** Every written balance of the account and the currency up to the last day, newest first, each
as a card: its description, its date and amount, the balance on that day, and the difference.

```
WRITTEN BALANCES                              [+ Add]
App check before holidays
20 Dec 2026                       47 000.00 UAH  [x]
On that day                       47 150.00 UAH
Difference                          +150.00 UAH

Opening check
1 Jan 2026                        10 000.00 UAH  [x]
On that day                       10 000.00 UAH   ✓
```

- A difference of 0.00 is shown as a check mark; another one is its own line in the danger color.
- Written balances of one date are separate cards with the same On that day; the difference stands on the first of
  them and compares their sum.
- Without a written balance the section says `No written balances`.
- **Add** opens the dialog `Add Written Balance`: it names the account, and asks for a date, an amount in the
  currency of the row (it may be below zero), and a description. It writes a balance through `balances.create`,
  with its rules.
- **Delete** on a card deletes that balance through `balances.delete`, after a confirmation that names its amount
  and date.
- A written balance is not edited here: it is deleted and added again.

### What stays

- The table `balances`, its service, its rules, and its place in Export All and in backups.
- A link that opens the page on an account (from the Capital report, from the related records of an account) opens
  the page with the filter of that account.

## Public interface

`AccountBalanceService` (in `electron/services/account-balances.ts`), signatures unchanged:

- `on(day, currency): AccountBalances`: what every account held on a day, by the rule of this design.
- `onDays(days, currency): AccountBalances[]`: the same for several days in one read, oldest first.
- `held(day): HeldBalance[]`: every account and currency with its balance on the day, without conversion; for
  `BalanceCheckService`.

`AccountBalance.date` is the date of the last transaction of the item, or of its start balance.

`BalanceCheckService` (in `electron/services/balance-checks.ts`), new, read only:

- `list(options): { items: BalanceCheckRow[]; total: number }`: the rows of the page. `options` holds the period of
  the selected year, the filters, the search, the sort, and the page; a bad option is answered as on the other
  lists.
- `export(options): string[][]`: the rows of `list` without paging, as a table.
- `details(accountId, currency, period): Result<BalanceCheckDetails>`: the coverage stretches and the written
  balances of a row; `Account not found` for an unknown account.

```ts
type StatementCoverage = 'covered' | 'partly' | 'none';

type BalanceCheckRow = {
  account_id: number;
  account_name: string;
  account_number: string | null;
  iban: string | null;
  account_currency: string | null;
  account_status: AccountStatus;
  institution_id: number;
  institution_name: string;
  institution_kind: InstitutionKind;
  currency: string;
  balance: number;
  last_transaction: string | null;
  written: number | null;
  written_on: string | null;
  on_that_day: number | null;
  difference: number | null;
  coverage: StatementCoverage | null;
};

type BalanceCheckDetails = {
  coverage: StatementCoverage | null;
  stretches: { from: string; to: string; covered: boolean; imports: { id: number; file_name: string }[] }[];
  written: {
    id: number;
    date: string;
    amount: number;
    description: string | null;
    on_that_day: number;
    /** On the first line of a date only. */
    difference: number | null;
  }[];
};
```

IPC: `balanceChecks: ['list', 'export', 'details']`. Adding and deleting a written balance use the methods of
`balances` the renderer already calls.

## Data model

No change, no migration. Read: `transactions` (`account_id`, `original_currency`, `original_amount`, `bank_date`),
`account_start_balances`, `balances`, `statements` with `statement_imports`, `accounts`, `institutions`.

## Module shape

- `electron/services/account-balances.ts`: `AccountBalanceService` reads the sums of the transactions by account,
  currency, and bank date in one grouped read up to the last day asked, and the start balances; the balances of
  several days come from running sums. It no longer takes the view of the balances.
- `electron/services/balance-checks.ts`: `BalanceCheckService`, a new module of the domain of balances. It takes
  `AccountBalanceService`, read repositories of the balances view, of the statements, and of the accounts view. The
  coverage of an account is a pure function in this file over its periods and the days checked.
- `electron/services/services.ts`: builds both; `electron/ipc/contract.ts`: the methods above.
- `src/pages/BalancesPage.tsx`: rewritten on the shared parts of `src/components/data` (table, toolbar, filter
  panel, details panel), without `recordPage`. `src/pages/balances/`: the details sections and the Add dialog.
- `src/layout/menu.ts`: `data/balances` moves to the section Statements, after Reconciliation, with the label and the
  title `Balance Check`; the id of the page stays.
- `src/gallery/pages/BalanceCheck.tsx`: the prototype of the branch `balance_check_page_prototype` is the look of
  the page. Its table, details sections, and dialog move to `src/pages/balances/` and the gallery page shows those
  parts in their states; the sample page with its own year select and state does not stay.
- Documents: `docs/balances.md` (the page, the check, the coverage; the sections on the total balance and on the
  balance on a day are replaced), `docs/reports.md` (what an account held on a day), `docs/accounts.md` (what a
  start balance is used for), `docs/statements.md` (coverage), `docs/user-interface.md`, `electron/README.md`,
  `src/README.md`.

## Architecture map

`docs/architecture/grand-capital.c4`: `AccountBalanceService` reads transactions and start balances instead of
balances; `BalanceCheckService` is added, reading `AccountBalanceService`, balances, and statements.

## Boundaries

- `electron/README.md`: what an account held on a day is answered only by `AccountBalanceService`. Reports keep
  calling it and are not changed; `BalanceCheckService` calls it too and never sums transactions itself.
- `electron/README.md`: services are built only in `createServices`; `ipc/` takes types only. Tests go through the
  services of `createServices`.
- The coverage here is of statements over days of an account. It is not `services/core/coverage.ts`, which is
  about the days an online source answered for, and does not use it.
- The speed of `onDays` over a history of days is kept within the limit the report tests already set.

## Not in this release

A report of coverage by month on the page Reports, a warning icon on the page Accounts, editing a written balance,
a balance after worked out by the app and compared with the one of the bank, removing the import and the batch
methods of `BalanceService`.
