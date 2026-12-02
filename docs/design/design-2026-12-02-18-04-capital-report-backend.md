Status: Approved (2026-12-02)

# Design — Capital Report Backend

## Problem

The Capital report shows what is owned on a day: the portfolio, the money in accounts, and cash, less the taxes still
due; how long it would last; and how it changed over the year and across years. This release adds only the backend
that answers it, and with it the one place that says what an account held on a day.

## Public interface

### `AccountBalanceService` (new, in `electron/services/account-balances.ts`)

Built by `createServices` as `accountBalances`. A calculation several reports share: it only reads, takes every day
from the caller, answers plain values, and is not reachable over IPC.

- `on(day: string, currency: string): AccountBalances`: what every account held on a day.
- `onDays(days: string[], currency: string): AccountBalances[]`: the same for several days, oldest first, in one
  read of the balances.

The rule, for an account and an original currency:

- The balance on a day is the sum of the records of the latest date that is in the year of the day and not after
  the day.
- A currency of the account without such a record holds nothing.
- An account without any such record, in any currency, holds what it held at the end of the year before, by the
  same rule for December 31 of that year; nothing when that year has no record either. It does not look further
  back.
- A crypto account holds no balance. A closed account counts like an active one.
- The amount is converted from the original currency at the stored rate of the day asked, not of the date of the
  record; without a rate it counts as 0 and is counted in `unconverted`.
- An account of the institution Cash is `cash`; every other account is `bank`: accounts and cards of banks, money
  accounts of brokers, and money accounts of exchanges.

```ts
type AccountBalance = {
  account_id: number;
  account: string;
  last_four: string | null;
  account_type: AccountType;
  /** The currency of the account; null for a multi-currency account. */
  account_currency: string | null;
  institution_id: number;
  institution: string;
  kind: 'bank' | 'cash';
  original_currency: string;
  original_amount: number;
  amount: number; // 0 without a rate
  /** The date of the records used. */
  date: string;
};
type AccountBalances = {
  as_of: string;
  items: AccountBalance[]; // by institution, account, then currency
  banks: number;
  cash: number;
  total: number;
  unconverted: UnconvertedSummary;
};
```

### `CapitalReportService` (new, in `electron/services/capital-reports.ts`)

Built by `createServices` as `capitalReports`. Every method takes a default currency and its periods from the
caller, only reads, and answers a `Result` with the issues of its options, as the other report services do. The
capital of a period is that of its last day; its start is the day before the period.

#### What is counted

- **Investments** are the market value of the portfolio on the day, of `PortfolioValuationService`, with its
  warnings. Crypto is not part of the capital.
- **Banks** and **cash** are of `AccountBalanceService`; together they are the **liquid cash before taxes**.
- **Taxes due** on a day are those of the tax year of the day and of the tax year before it, of
  `TaxesDueService.due`: a settled year is due nothing, so the year before counts only until May 1. Each tax year is
  asked once per call.
- **Liquid cash** is the liquid cash before taxes less the taxes due, and the **net worth** is the investments plus
  the liquid cash. Both keep their sign.
- An account **with a balance** holds something other than 0 in an original currency; its currencies of 0 stay in
  it. An account that holds 0 in every currency is not a row of `accounts` and is not counted in `summary`.
- **Composition and timeline** are of the capital before taxes: the taxes due belong to no institution, currency,
  or month, and are given next to them.
- **Runway** is a capital divided by the average spending of the last 12 whole months before the day, by
  `runwayFromMonthly`. Its change against the start is in months. `summary` and `history` read the spending of every
  day they ask in one `ExpenseReportService.totalsBy(..., 'month')` and add the 12 months of each day;
  `runwayScenarios` reads it with `ExpenseReportService.trailingMonthlyAverage`, which also gives the mandatory part.
  Both give the same figure.
- **Attribution of the change.** `start net worth + cash flow + market gain = final net worth`, where the market
  gain is the change of the market value of the portfolio less the net invested of the period, and the cash flow is
  the change of the liquid cash plus the net invested: the money the period brought, wherever it went.
- **Runway scenarios.** Three levels of monthly spending from the last 12 whole months: `minimum`, the mandatory
  expenses only; `baseline`, all expenses; `stress`, all expenses plus 30%. The net passive income per month is the
  passive income of those months less its expected tax (`IncomeReportService.totals`), divided by 12. A scenario has,
  for the net worth and for the liquid cash, the runway without the passive income and with it: the capital divided
  by the spending less the passive income. When the passive income covers the spending the runway has no end.
- What has no rate counts as 0; `unconverted` adds up what the portfolio and the balances name.

#### Methods

- `summary(options: ReportPeriodOptions): Result<CapitalSummaryReport>`: the capital on the last day and at the
  start with the change of each part, the number of accounts and of stocks, the runway with its change, the
  composition by type, by institution, and by original currency, and the attribution of the change.
- `accounts(options): Result<CapitalAccountsReport>`: the accounts with a balance on the last day, largest first,
  each with its share and its original currencies; the totals of the banks and of the cash, the taxes due, and the
  total after them.
- `monthlyTimeline(options): Result<CapitalTimelineReport>`: always 12 months, each with the investments, the banks,
  and the cash of its last day (of the last day of the period for a partial month) and the change against the month
  before; future months marked.
- `runwayScenarios(options): Result<RunwayScenariosReport>`: the three scenarios on the last day.
- `history(options: CapitalHistoryOptions): Result<CapitalHistoryPoint[]>`: one point per year of a range, oldest
  first: the capital of its last day (of the last day of `current_period` for the current year), the change of the
  net worth against the year before, and the runway.
- `totals(asOf: string, currency: string): CapitalTotals`: the capital on a day, for other reports. It answers plain
  values, checks nothing, and is not reachable over IPC.

```ts
type CapitalTotals = {
  as_of: string;
  investments: number;
  banks: number;
  cash: number;
  liquid_before_taxes: number;
  taxes_due: number;
  liquid_cash: number;
  net_worth: number;
};
type Change = { amount: number; percent: number | null }; // percent null when the start is not above 0
type CapitalSlice = { key: string; name: string; amount: number; percent: number | null };
type RunwayPair = { net_worth: Runway | null; liquid_cash: Runway | null }; // null without expenses
type CapitalSummaryReport = PortfolioWarnings & {
  period: DateRange;
  start: CapitalTotals;
  end: CapitalTotals;
  net_worth_change: Change;
  liquid_cash_change: Change;
  investments_change: Change;
  accounts: number;
  stocks: number;
  taxes_due_by_year: { tax_year: number; due: number }[]; // only the years with something due
  monthly_expenses: number; // of the last 12 whole months
  runway: RunwayPair;
  runway_change_months: { net_worth: number | null; liquid_cash: number | null };
  composition: {
    by_type: CapitalSlice[]; // investments, banks, cash
    by_institution: CapitalSlice[]; // a broker with its portfolio and its money; Cash as one
    by_currency: CapitalSlice[]; // the trading currency of a stock, the original currency of a balance
  };
  attribution: { start: number; cash_flow: number; market_gain: number; final: number; net_invested: number };
};
type CapitalAccountRow = {
  account_id: number;
  account: string;
  last_four: string | null;
  account_type: AccountType;
  institution_id: number;
  institution: string;
  kind: 'bank' | 'cash';
  currency: string | null; // null when the account holds several currencies
  amount: number;
  percent: number | null; // of the accounts
  currencies: { currency: string; original_amount: number; amount: number; percent: number | null; date: string }[];
};
type CapitalAccountsReport = {
  as_of: string;
  rows: CapitalAccountRow[];
  banks: number;
  cash: number;
  total: number;
  taxes_due: number;
  net_total: number;
  unconverted: UnconvertedSummary;
};
type CapitalMonthlyPoint = {
  month: number;
  investments: number;
  banks: number;
  cash: number;
  total: number; // before taxes
  change: number | null; // against the month before; null for January and a future month
  partial: boolean;
  future: boolean;
};
type CapitalTimelineReport = { period: DateRange; taxes_due: number; points: CapitalMonthlyPoint[] };
type RunwayScenario = {
  key: 'minimum' | 'baseline' | 'stress';
  monthly_spend: number;
  passive_coverage_percent: number | null;
  /** Whether the passive income covers the spending: the runway with it has no end. */
  covered: boolean;
  without_passive: RunwayPair;
  with_passive: RunwayPair; // null in each when covered
  gain_months: { net_worth: number | null; liquid_cash: number | null };
};
type RunwayScenariosReport = {
  as_of: string;
  months: MonthlyDateRange; // the last 12 whole months
  net_passive_monthly: number;
  net_worth: number;
  liquid_cash: number;
  scenarios: RunwayScenario[];
};
type CapitalHistoryOptions = YearRange & { currency: string; current_period?: DateRange };
type CapitalHistoryPoint = CapitalTotals & {
  year: number;
  net_worth_yoy_percent: number | null;
  monthly_expenses: number;
  runway: RunwayPair;
  partial: boolean;
};
```

Issues: `currency` that is not a default one, a date that is not a day, `from` after `to`, a range of years out of
order, each under its field, with the messages of the other reports (`periodReportIssues`, `historyIssues`).

### `TaxesDueService`

- `due(taxYear: number, currency: string): number`: the `due` of `forTaxYear`, and 0 for a settled year without
  reading anything.

### `ExpenseReportService`

`trailingMonthlyAverage` also answers `mandatory` and `mandatory_monthly_average`, the mandatory expenses of the same
months.

### IPC

`methods` of `ipc/contract.ts` gains `capitalReports`: `summary`, `accounts`, `monthlyTimeline`, `runwayScenarios`,
`history`.

## Data model

None. No migration.

## Module shape

- `electron/services/account-balances.ts`: `AccountBalanceService` over the balances view and `RateService`. A
  shared calculation next to `taxes-due.ts` and `portfolio-valuation.ts`.
- `electron/services/capital-reports.ts`: `CapitalReportService` over `AccountBalanceService`,
  `PortfolioValuationService` (with `totalsOn` and `byBroker` of the investments report release), `TaxesDueService`,
  `ExpenseReportService`, `IncomeReportService`, `InstitutionService` (the names of the brokers), and
  `CurrencyService`. It reads no view.
- `electron/services/taxes-due.ts`: `due` of a tax year.
- `electron/services/expense-reports.ts`: the mandatory part of the trailing average.
- `electron/services/services.ts`, `electron/services/index.ts`, `electron/ipc/contract.ts`: build them, export their
  types, list the methods of the report.
- `tests/unit/account-balances/`, `tests/unit/capital-reports/`: their suites, through `createServices`;
  `tests/unit/reports/reports.trailing.test.ts` gets the mandatory part.
- `tests/unit/reports-crosscheck/capital.crosscheck.test.ts`: the investments against the market value of the
  investment report, the taxes due against `TaxesDueService`, the net invested of the attribution against the
  investment report, a year whose balances are all dated December 31 against the total balance of
  `BalanceService`, the last month of the timeline and the year of the history against the summary, and the monthly spending and the
  runway of the summary against the baseline scenario.
- `tests/performance/capital-reports.large.test.ts`: 10 years of data (30 accounts with a balance every month, 5,000
  investments with daily prices, 20,000 incomes, 50,000 expenses). Every method of a year, and `history` of all the
  years, answer within 200 ms.
- Docs: `docs/reports.md` gets the capital reports; `docs/balances.md` the balance of an account on a day.

## Architecture map

`account-balances` and `capital-reports` join the group `Reports and years` of `docs/architecture/grand-capital.c4`,
with dependencies on `portfolio-valuation`, `taxes-due`, `expense-reports`, and `income-reports`; the pictures are
regenerated.

## Boundaries

- `electron/README.md`, shared calculations: `AccountBalanceService` only reads, through `ReadRepository` and
  `RateService` with stored rates, never converts or fetches, never depends on `YearService`, takes every day from
  the caller, and is not listed for IPC.
- New rule, written into `electron/README.md`: what an account held on a day is answered only by
  `AccountBalanceService`. No report reads the balances itself, so the rule can later be replaced by balances worked
  out from the records of the accounts without changing a report.
- `electron/README.md`, report services: `CapitalReportService` only reads, takes every period from the caller, and
  never depends on `YearService`.
- One owner of a shared figure: the value of the portfolio is of `PortfolioValuationService`, the taxes due of
  `TaxesDueService`, the spending of `ExpenseReportService`, the passive income of `IncomeReportService`; the capital
  is owned here and given to the Year Comparison report through `totals`. `tests/unit/reports-crosscheck` checks that
  the reports agree.
- The total balance of the Balances page stays with `BalanceService` as it is.
