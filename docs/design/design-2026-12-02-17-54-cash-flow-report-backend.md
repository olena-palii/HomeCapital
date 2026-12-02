Status: Approved (2026-12-02)

# Design — Cash Flow Report Backend

## Problem

The Cash Flow report shows where the income of a year went: taxes, fees, expenses, investments, and what was left as
cash, month by month and across years. This release adds only the backend that answers it. It calculates nothing of
its own about a record: it puts together the figures the other reports own, so every number on it is equal to the
same number on its own report.

## Public interface

`CashFlowReportService` (new, in `electron/services/cash-flow-reports.ts`), built by `createServices` as
`cashFlowReports`. Every method takes a default currency and its periods from the caller, only reads, and answers a
`Result` with the issues of its options, as the other report services do.

### What is counted

Each figure is of the report that owns it, for the same period and currency:

| Figure       | Owner                     | What it is                                                               |
| ------------ | ------------------------- | ------------------------------------------------------------------------ |
| Gross income | `IncomeReportService`     | incomes and dividends as whole amounts                                   |
| Taxes        | `TaxFeeReportService`     | every tax by its payment date, External ones included, returns with sign |
| Fees         | `TaxFeeReportService`     | every commission plus the hidden fees of transfers                       |
| Expenses     | `ExpenseReportService`    | every expense, refunds with their sign                                   |
| Net invested | `InvestmentReportService` | buys less sells of stocks                                                |

From them:

- **Net income** is `gross income - taxes - fees`.
- **Net savings** is `net income - expenses`.
- **Liquid cash** is `net savings - net invested`: what the year left as cash. It is an estimate from the records of
  the year, not a balance of the accounts.
- **Savings rate** is the net savings as a percent of the net income, and the **invested rate** the net invested as
  a percent of the net income; both `null` when the net income is not above 0.
- **Breakdown of the gross income.** `expenses + net invested + taxes + fees + liquid cash` is always equal to the
  gross income. Each part has its percent of the gross income; a part not above zero has none, and neither has any
  part when the gross income is not above 0.
- A figure below zero is given with its sign: more sold than bought makes the net invested negative, and a year that
  invested more than it saved has a negative liquid cash.
- What has no rate into the report currency counts as 0 in its figure. `unconverted` names each record without a rate
  once, from the owner of the record: the incomes and the dividends from `IncomeReportService` (the fees linked to
  them are not named there), every tax, commission, and hidden fee from `TaxFeeReportService`, the expenses from
  `ExpenseReportService`, and the trades from `InvestmentReportService` (its fees of investing are not named there).

### Methods

- `summary(options: ReportPeriodOptions): Result<CashFlowSummaryReport>`: the figures of the period, the same per
  whole month, the breakdown of the gross income, the rates, and the year-over-year of the net savings and of the net
  invested by `yoyWithRunRate`.
- `monthlyTimeline(options): Result<CashFlowTimelineReport>`: always 12 months, each with every figure and its
  savings rate, and whether it is partial or still to come; the averages of the gross income and of the net savings
  per whole month.
- `history(options: CashFlowHistoryOptions): Result<CashFlowHistoryPoint[]>`: one point per year of a range, oldest
  first, with every figure, the savings rate, the change of the net savings against the year before and, for a
  partial year, the run-rate of the gross income.
- `totals(period: DateRange, currency: string): CashFlowTotals`: the figures other reports reuse. It answers plain
  values, checks nothing, and is not reachable over IPC.

```ts
type CashFlowAmounts = {
  gross_income: number;
  incomes: number;
  dividends: number;
  taxes: number;
  fees: number;
  commissions: number;
  hidden_fees: number;
  net_income: number;
  expenses: number;
  net_savings: number;
  net_invested: number;
  liquid_cash: number;
  savings_rate: number | null;
};
type CashFlowPartKey = 'expenses' | 'net_invested' | 'taxes' | 'fees' | 'liquid_cash';
type CashFlowSummaryReport = ReportPeriodMeta &
  CashFlowAmounts & {
    invested_rate: number | null;
    net_income_percent: number | null; // of the gross income
    net_savings_percent: number | null; // of the gross income
    liquid_cash_percent: number | null; // of the net savings; null when they are not above 0
    monthly_average: CashFlowAmounts; // over the whole months
    breakdown: { key: CashFlowPartKey; amount: number; percent: number | null }[]; // largest first
    net_savings_yoy: YoyMetrics;
    net_invested_yoy: YoyMetrics;
    unconverted: UnconvertedSummary;
  };
type CashFlowMonthlyPoint = CashFlowAmounts & { month: number; partial: boolean; future: boolean };
type CashFlowTimelineReport = ReportPeriodMeta & {
  gross_income_average: number;
  net_savings_average: number;
  points: CashFlowMonthlyPoint[];
  totals: CashFlowAmounts; // of the period
};
type CashFlowHistoryOptions = YearRange & { currency: string; current_period?: DateRange };
type CashFlowHistoryPoint = CashFlowAmounts & {
  year: number;
  net_savings_yoy_percent: number | null;
  partial: boolean;
  gross_income_annualized: number | null;
};
type CashFlowTotals = CashFlowAmounts & { unconverted: UnconvertedSummary };
```

Issues: `currency` that is not a default one, a date that is not a day, `from` after `to`, a range of years out of
order, each under its field, with the messages of the other reports (`periodReportIssues`, `historyIssues`).

### The four owners

Each owner gives its figures of a period at once and split by month or by year, in one read, so the timeline and the
history never ask it once per month or per year:

```ts
/** `YYYY-MM` for a month, `YYYY` for a year. Only the months or the years with records are in the map. */
type TotalsBy = 'month' | 'year';

class IncomeReportService {
  totalsBy(period: DateRange, currency: string, by: TotalsBy): Map<string, IncomeTotals>;
}
class TaxFeeReportService {
  totalsBy(period: DateRange, currency: string, by: TotalsBy): Map<string, TaxFeeTotals>;
}
class InvestmentReportService {
  totalsBy(period: DateRange, currency: string, by: TotalsBy): Map<string, InvestmentTotals>;
}
class ExpenseReportService {
  totals(period: DateRange, currency: string): ExpenseTotals;
  totalsBy(period: DateRange, currency: string, by: TotalsBy): Map<string, ExpenseTotals>;
}
type ExpenseTotals = { total: number; unconverted: UnconvertedSummary };

type IncomeTotals = {
  // ...what it has
  /** The incomes and the dividends without a rate, the fees linked to them left out. */
  unconverted_records: UnconvertedSummary;
};
type InvestmentTotals = {
  // ...what it has
  /** The trades without a rate, the fees of investing left out. */
  unconverted_trades: UnconvertedSummary;
};
```

They answer plain values, check nothing, and are not listed for IPC. `totals` of a period is equal to the sum of its
`totalsBy`, the unconverted included.

To split its unconverted by month or by year, the incomes need to know which record a fee without a rate is linked
to: `FeeService.linkedCharges` gives them per record, in the same read:

```ts
type LinkedCharges = {
  // ...what it has
  /** By record id, the original currency of every fee linked to it without a rate. */
  unconverted_by: Map<number, string[]>;
};
```

### IPC

`methods` of `ipc/contract.ts` gains `cashFlowReports`: `summary`, `monthlyTimeline`, `history`.

## Data model

None. No migration.

## Module shape

No new domain: a report service next to the other report services.

- `electron/services/cash-flow-reports.ts`: `CashFlowReportService` over `IncomeReportService`,
  `TaxFeeReportService`, `ExpenseReportService`, `InvestmentReportService`, and `CurrencyService`. It reads no view.
- `electron/services/income-reports.ts`, `tax-fee-reports.ts`, `investment-reports.ts`, `expense-reports.ts`:
  `totalsBy`, `totals` of the expenses, `unconverted_records` of the incomes, and `unconverted_trades` of the
  investments.
- `electron/services/fees.ts`: `unconverted_by` of `linkedCharges`; `linkedCharges` sums the linked fees by record in
  the database, and `transferHiddenFees` reads every fee linked to a transfer at once for many transfers, with the
  same rules and results.
- `electron/services/services.ts`, `electron/services/index.ts`, `electron/ipc/contract.ts`: build it, export its
  types, list its methods.
- `tests/unit/cash-flow-reports/`: its suites, through `createServices`; the suites of the four owners get their
  `totalsBy`.
- `tests/unit/reports-crosscheck/cash-flow.crosscheck.test.ts`: one set of data given to every report: the gross
  income, the taxes, the fees, the expenses, and the net invested of the Cash Flow report are equal to those of the
  reports that own them, for a year, for every month, and across years.
- `tests/performance/cash-flow-reports.large.test.ts`: 10 years of data of every kind (20,000 incomes, 5,000
  dividends, 50,000 expenses, 10,000 taxes, 10,000 commissions, 5,000 transfers, 5,000 investments). `summary`,
  `monthlyTimeline`, and `totals` of a year answer within 200 ms, and `history` of all the years within 400 ms: it
  adds up four reports over 10 years, one read of each.
- Docs: `docs/reports.md` gets the cash flow reports.

## Architecture map

`cash-flow-reports` joins the group `Reports and years` of `docs/architecture/grand-capital.c4`, with dependencies on
`income-reports`, `tax-fee-reports`, `expense-reports`, and `investment-reports`; the pictures are regenerated.

## Boundaries

- `electron/README.md`, report services: it only reads, never converts or fetches, takes every period from the
  caller, and never depends on `YearService`.
- One owner of a shared figure: this report owns only what it derives (net income, net savings, liquid cash, the
  rates, the breakdown). It reads no table or view and no fee link, so a rule of an owner changes here by itself.
  `tests/unit/reports-crosscheck` checks that the reports agree.
- New rule, written into `electron/README.md`: a report service that owns figures gives them through `totals` for a
  period and through `totalsBy` split by month or by year, each in one read; a report that puts figures together
  never asks an owner once per month or per year.
- `electron/README.md`, IPC: listed methods take and return plain data, so `totals` and `totalsBy` are not listed.
