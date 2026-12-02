Status: Approved (2026-12-02)

# Design — Taxes & Fees Report Backend

## Problem

The Taxes & Fees report shows what a year cost besides spending: the taxes paid, the taxes still due, and the fees of
banks and brokers, the hidden ones of transfers included. This release adds only the backend that answers it, on top
of the shared report foundation and the income reports, so the page and the Cash Flow report read one Taxes and one
Fees.

## Public interface

`TaxFeeReportService` (new, in `electron/services/tax-fee-reports.ts`), built by `createServices` as `taxFeeReports`.
Every method takes a default currency and its periods from the caller, only reads, and answers a `Result` with the
issues of its options, as `IncomeReportService` does.

### What is counted

- **Taxes** are the taxes dated in the period, by their date and not by their tax year, of every type, External or on
  an account, returns with their sign. A tax is **withheld** when `withheld` is set, an External tax always;
  otherwise it is **direct**.
- **Commissions** are the commissions dated in the period, of every type, External or on an account, refunds with
  their sign.
- **Hidden fees** are the hidden fees of the transfers received in the period, `FeeService.transferHiddenFees`: only
  a loss of 0.01 or more, by the received date, already lowered by the External charges linked to the transfer.
- **Fees** are the commissions plus the hidden fees. The **burden** is the taxes plus the fees.
- **Taxes due** are of the tax year of `period.from`, whatever the end of the period:
  `TaxesDueService.forTaxYear`, unchanged.
- **Effective tax rate** is the taxes of a period against the gross income of that period, the gross of
  `IncomeReportService.totals`: incomes and dividends as whole amounts.
- A fee type is the `type` of a commission: `banking`, `atm`, `broker`, `unknown`, and `hidden_fee` for the hidden
  fees. The flag `investment` is not read by this report.
- The institution of a commission is its `institution_id`; without one, the institution of its account; an External
  commission without either is of `External`; anything else is `Unknown`. The institution of a hidden fee is that of
  the account that received.
- **Bank commissions** are the commissions of the types `banking` and `atm` plus the hidden fees.
- A row not above zero takes no share. A record without a rate into the report currency counts as 0 and is counted
  in `unconverted`.

### Methods

- `summary(options: ReportPeriodOptions): Result<TaxFeeSummaryReport>`: the totals, the taxes by type with their
  direct and withheld parts and their countries, the fees by type with their institutions, the taxes due, the
  effective tax rate, the year-over-year of the burden by `yoyWithRunRate`, the averages per whole month, and the
  rate quality. Rows come largest first, then by name; a row with nothing in the period is left out.
- `monthlyTimeline(options): Result<TaxFeeTimelineReport>`: always 12 months, each with its taxes by type, direct and
  withheld, commissions, and hidden fees, and whether it is partial or still to come; the average burden of the
  whole months.
- `taxesByCountry(options): Result<TaxCountryRow[]>`: the taxes per country, largest first, with share and count; the
  taxes without a country are one row with `country: null`.
- `bankCommissions(options): Result<BankCommissionsReport>`: per institution the commissions of the types `banking`
  and `atm`, the hidden fees, and their count, largest total first; the totals and the number of transfers with a
  hidden fee.
- `topTaxes(options: TopFeesOptions): Result<TopTaxRow[]>`, `topCommissions(options): Result<TopCommissionRow[]>`,
  `topHiddenFees(options): Result<TopHiddenFeeRow[]>`: the largest of the period, then the latest, then by id;
  `limit` is 5 by default, from 1 to 50. Returns and refunds are not in them.
- `history(options: TaxFeeHistoryOptions): Result<TaxFeeHistoryPoint[]>`: one point per year of a range, oldest
  first, with the taxes by type, the commissions, the hidden fees, the gross income, the effective tax rate, the
  change of the burden against the year before and, for a partial year, its run-rate. The hidden fees of the range
  are read once.
- `totals(period: DateRange, currency: string): TaxFeeTotals`: the figures other reports reuse. It answers plain
  values, checks nothing, and is not reachable over IPC.

```ts
type FeeTypeKey = CommissionType | 'hidden_fee';
type TaxTypeRow = {
  type: TaxType;
  total: number;
  direct: number;
  withheld: number;
  count: number;
  total_percent: number | null;
  countries: { country: string | null; amount: number }[]; // largest first
};
type FeeInstitution = { institution_id: number | null; institution: string; external: boolean };
type FeeTypeRow = {
  type: FeeTypeKey;
  total: number;
  count: number; // commissions, or transfers with a hidden fee
  total_percent: number | null;
  institutions: (FeeInstitution & { amount: number; count: number })[]; // largest first
};
type TaxFeeSummaryReport = ReportPeriodMeta &
  YoyMetrics & {
    taxes: number;
    direct_taxes: number;
    withheld_taxes: number;
    commissions: number;
    hidden_fees: number;
    fees: number;
    burden: number;
    taxes_percent: number | null; // of the burden
    withheld_percent: number | null; // of the taxes
    gross_income: number;
    effective_tax_rate: number | null; // null when the gross is not above 0
    taxes_monthly_average: number;
    fees_monthly_average: number;
    taxes_by_type: TaxTypeRow[];
    fees_by_type: FeeTypeRow[];
    taxes_due: TaxesDueSummary;
    unconverted: UnconvertedSummary;
    rate_matches: RateMatchCounts;
  };
type TaxFeeMonthlyPoint = {
  month: number;
  taxes: number;
  by_tax_type: Record<TaxType, number>;
  direct: number;
  withheld: number;
  commissions: number;
  hidden_fees: number;
  partial: boolean;
  future: boolean;
};
type TaxFeeTimelineReport = ReportPeriodMeta & { average: number; points: TaxFeeMonthlyPoint[] };
type TaxCountryRow = { country: string | null; amount: number; percent: number | null; count: number };
type BankCommissionsReport = {
  period: DateRange;
  rows: (FeeInstitution & { commissions: number; hidden_fees: number; total: number; count: number })[];
  commissions: number;
  hidden_fees: number;
  total: number;
  hidden_fee_transfers: number;
};
type TopFeesOptions = ReportPeriodOptions & { limit?: number };
type TopFeeRow = {
  id: number;
  date: string;
  description: string | null;
  original_amount: number;
  original_currency: string;
  amount: number;
};
type TopTaxRow = TopFeeRow & { type: TaxType; country: string | null; withheld: boolean };
type TopCommissionRow = TopFeeRow & FeeInstitution & { type: CommissionType };
type TopHiddenFeeRow = FeeInstitution & {
  transfer_id: number;
  date: string; // received
  account_id: number; // the account that received
  original_amount: number; // in the received currency
  original_currency: string;
  amount: number;
};
type TaxFeeHistoryOptions = YearRange & { currency: string; current_period?: DateRange };
type TaxFeeHistoryPoint = {
  year: number;
  taxes: number;
  by_tax_type: Record<TaxType, number>;
  commissions: number;
  hidden_fees: number;
  burden: number;
  gross_income: number;
  effective_tax_rate: number | null;
  yoy_percent: number | null;
  partial: boolean;
  annualized: number | null;
};
type TaxFeeTotals = {
  taxes: number;
  direct_taxes: number;
  withheld_taxes: number;
  commissions: number;
  hidden_fees: number;
  fees: number;
  unconverted: UnconvertedSummary;
};
```

Issues: `currency` that is not a default one, a date that is not a day, `from` after `to`, a range of years out of
order, a `limit` out of its range, each under its field, with the messages of the other reports
(`periodReportIssues`, `historyIssues`).

### IPC

`methods` of `ipc/contract.ts` gains `taxFeeReports`: `summary`, `monthlyTimeline`, `taxesByCountry`,
`bankCommissions`, `topTaxes`, `topCommissions`, `topHiddenFees`, `history`.

## Data model

None. No migration.

## Module shape

No new domain: a third report service next to `expense-reports.ts` and `income-reports.ts`.

- `electron/services/tax-fee-reports.ts`: `TaxFeeReportService` over the taxes view, the commissions view,
  `FeeService` (the hidden fees), `TaxesDueService`, `IncomeReportService` (the gross income), `InstitutionService`,
  `AccountService`, and `CurrencyService`.
- `electron/services/services.ts`, `electron/services/index.ts`, `electron/ipc/contract.ts`: build it, export its
  types, list its methods.
- `tests/unit/tax-fee-reports/`: its suites, through `createServices`.
- `tests/unit/reports-crosscheck/taxes-fees.crosscheck.test.ts`: the gross income against `IncomeReportService`, the
  taxes due against `TaxesDueService`, the hidden fees against `FeeService.transferHiddenFees`, and `totals` against
  the summary.
- `tests/performance/tax-fee-reports.large.test.ts`: 10 years of data (10,000 taxes, 10,000 commissions, 5,000
  transfers). Every method of a year, and `history` of all the years, answer within 200 ms.
- Docs: `docs/reports.md` gets the taxes and fees reports.

## Architecture map

`tax-fee-reports` joins the group `Reports and years` of `docs/architecture/grand-capital.c4`, with dependencies on
`income-reports`, `taxes-due`, and the group of `FeeService`; the pictures are regenerated.

## Boundaries

- `electron/README.md`, report services: it only reads, never converts or fetches, takes every period from the
  caller, and never depends on `YearService`. Sums go through `ReadRepository.sum`; the hidden fees come only from
  `FeeService`, the only reader of the link of a fee to its record.
- `electron/README.md`, shared calculations: the taxes due come from `TaxesDueService` as they are; this report adds
  no rule of its own to them.
- One owner of a shared figure: the gross income is of `IncomeReportService.totals`; the taxes and the fees of a
  period are owned here and given to the Cash Flow report through `totals`; `tests/unit/reports-crosscheck` checks
  that the reports agree.
- `electron/README.md`, IPC: listed methods take and return plain data, so `totals` is not listed.
