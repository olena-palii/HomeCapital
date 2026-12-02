Status: Approved (2026-12-01)

# Design — Shared Report Foundation

## Problem

Six reports are coming (Incomes, Taxes & Fees, Investments, Capital, Cash Flow, Year Comparison), and they need the
same calculations: run-rate and year-over-year, top-N folding, rate quality, External fees and hidden fees, taxes
due, and the value and the gains of the portfolio. Each calculation gets one owner, so every report shows the same
number for the same thing.

This release adds only that shared, read-only logic: no page, no IPC method, no table.

## Public interface

Every amount is in the report currency, a default currency the calling report has checked. A value that cannot be
worked out is counted as 0 and named in a warning of the answer (`unconverted`, `missing_prices`, `oversold`), as the
record tables do, so a report can say on top what is missing.

### `core/periods.ts`

- `yearBounds(year): DateRange`: `YYYY-01-01..YYYY-12-31`.
- `isPartialYear(period): boolean`: `period.to` is before December 31 of the year of `period.from`.
- `previousCalendarYear(period): DateRange`: the whole calendar year before the year of `period.from`.
- `trailingWholeMonths(asOf, count): DateRange`: the last `count` whole months. It ends on `asOf` when `asOf` is the
  last day of its month, otherwise on the last day of the month before: `2026-04-15`, 12 gives
  `2025-04-01..2026-03-31`.

### `core/reports.ts`

```ts
type ReportPeriodOptions = DateRange & { currency: string };
type ComparisonOptions = { currency: string; first: DateRange; second: DateRange }; // moved from expense-reports
type RateMatchCounts = { exact; nearest; cross; missing; exact_percent }; // moved from expense-reports
type UnconvertedSummary = { count: number; currencies: string[] }; // currencies A to Z
type ReportPeriodMeta = { period: DateRange; whole_months: MonthlyDateRange; is_partial: boolean };
type YoyMetrics = {
  annualized_total: number | null;
  previous_year_total: number | null;
  yoy_percent: number | null;
};
type RateGroup = { rate_match: RateMatch; original_currency: string; count: number };
type Runway = { total_months: number; years: number; months: number };
```

- `periodReportIssues(options, defaults)`, `comparisonIssues(options, defaults)`,
  `historyIssues(options: YearRange & { currency; current_period? }, defaults)`: the issues of the options every
  report takes, with the messages `ExpenseReportService` gives today.
- `reportPeriodMeta(period): ReportPeriodMeta`.
- `yoyWithRunRate({ total, wholeTotal, wholeMonths, isPartial, previousYearTotal }): YoyMetrics`: a partial year is
  compared by its run-rate, `wholeTotal / wholeMonths * 12`, a whole year by `total`; `annualized_total` is `null`
  for a whole year; `previous_year_total` and `yoy_percent` are `null` when the previous year is not above 0.
- `foldTopN<T>(items, limit, toOther): { items: T[]; folded: T[] }`: `items` as given when there are no more than
  `limit`; otherwise the first `limit - 1` and `toOther(rest)`, with the rest in `folded`. The caller sorts.
- `summarizeRateQuality(groups: RateGroup[]): { unconverted: UnconvertedSummary; rate_matches: RateMatchCounts }`:
  from the groups of one `ReadRepository.sum` by `original_currency` and `rate_match`.
- `runwayFromMonthly(capital, monthlyExpenses): Runway | null`: `null` when the expenses are not above 0; all zeros
  when the capital is not above 0; otherwise `capital / monthlyExpenses` rounded down to whole months.

### `ExpenseReportService` (in `electron/services/expense-reports.ts`)

- `trailingMonthlyAverage(asOf, currency, months = 12): Result<TrailingAverage>`: the spending of
  `trailingWholeMonths(asOf, months)` and its average per month. Issues on `currency` and on `asOf` as for a summary.
- Its other methods answer exactly as today; they are rebuilt on the helpers above. `SummaryOptions` becomes another
  name of `ReportPeriodOptions`.

```ts
type TrailingAverage = {
  period: MonthlyDateRange;
  total: number;
  monthly_average: number;
  unconverted: UnconvertedSummary;
};
```

### `FeeService` (in `electron/services/fees.ts`)

- `externalAdjustments(table: 'incomes' | 'dividends', recordIds, currency)`: per record, the sum of the External
  charges linked to it, commissions and taxes with an amount above 0, each converted at its own date. The whole
  amount of a record is its converted amount plus its adjustment. A record without External charges is not in the
  map. The fees are read once for all the records.
- `linkedTaxes(table: 'incomes' | 'dividends', recordIds, currency)`: per record, the sum of the taxes linked to it,
  External or on an account, returns with their sign, each converted at its own date. A record without linked taxes
  is not in the map. The taxes are read once for all the records.
- `linkedCharges(table: 'incomes' | 'dividends', recordIds, currency)`: the External adjustments and the linked taxes
  of the records in one read. An External tax is in both, and a fee without a rate is counted once in `unconverted`.
  A report that needs both reads this one.
- `transferHiddenFees(period, currency)`: the hidden fees of the transfers whose received date is in the period, by
  the rule of `of()`. Only a loss counts: a hidden fee of 0.01 or more in the received currency; a transfer that
  received more than the rate gives is left out. Each is converted from the received currency at the received date
  and belongs to the institution of the account that received. Items by date, then by transfer. The fees linked to
  the transfers are read once for all of them.

```ts
type ExternalAdjustments = { adjustments: Map<number, number>; unconverted: UnconvertedSummary };
type LinkedTaxes = { taxes: Map<number, number>; unconverted: UnconvertedSummary };
type LinkedCharges = {
  adjustments: Map<number, number>;
  taxes: Map<number, number>;
  unconverted: UnconvertedSummary;
};
type TransferHiddenFee = {
  transfer_id: number;
  date: string; // received date
  institution_id: number;
  account_id: number;
  amount: number;
  original_amount: number;
  original_currency: string;
};
type TransferHiddenFees = { items: TransferHiddenFee[]; total: number; unconverted: UnconvertedSummary };
```

### `TaxesDueService` (new, in `electron/services/taxes-due.ts`)

- `forTaxYear(taxYear, currency): TaxesDueSummary`.
  - A category counts when its tax rate for `taxYear` is above 0, by the rule of
    `IncomeCategoryService.taxRates` (a rate holds until the next year that has one).
  - **Gross.** The gross of an income is its converted amount plus its External charges
    (`FeeService.linkedCharges`): the Gross Income the Incomes and Cash Flow reports show. The gross of a
    category is the sum of the gross of its incomes dated in the calendar year `taxYear`, refunds with their sign.
  - **Expected.** `gross * tax_rate / 100`, per income, per category, and in total.
  - **Paid** is taxes only, never a commission, and never more than what is expected:
    1. Per income, the taxes linked to it (`FeeService.linkedCharges`), External or on an account, returns with
       their sign, count up to its expected taxes. What one income paid above its own expected taxes is lost: it
       does not pass to the other incomes. No tax above 0 counts against a refund income, and a tax return lowers
       what was paid.
    2. Per category, `linked` is the sum of what counted for its incomes, never below 0 and never above the expected
       taxes of the category; `left = expected - linked`.
    3. The direct taxes, those with `tax_year = taxYear` that are not withholding taxes, of every type, returns with
       their sign, are shared among the categories by what is left of each, and a category takes no more than what
       is left of it. What is above everything left does not count, and direct taxes not above 0 count nothing.
    4. `paid = linked + the share of the direct taxes`.
  - A tax linked to a dividend, an investment, or a transfer, and a withholding tax linked to nothing, are not paid
    taxes here.
  - **Due.** `expected - paid`, not below 0. The rows add up to the totals.
  - **Settled.** On and after May 1 of the year after `taxYear`, by today of the clock of the service, the year is
    settled: `settled` is true and `due` is 0 in every row and in the total, as rates and amounts are approximate.
  - `by_category` is sorted by `expected`, largest first, then by name.
  - Only incomes by category are taxed here: dividends and the gains of sold stocks are not part of it.

**Example.** Category A at 25% has two incomes of 1,000 gross, with taxes of 300 linked to the first and none to
the second: the first counts 250 and 50 is lost. Category B at 30% has one income of 3,000 and nothing linked. The
direct taxes of the year are 230.

| Category | Expected | Linked counted | Left  | Share of 230 direct | Paid | Due |
| -------- | -------- | -------------- | ----- | ------------------- | ---- | --- |
| A        | 500      | 250            | 250   | 50                  | 300  | 200 |
| B        | 900      | 0              | 900   | 180                 | 180  | 720 |
| Total    | 1,400    | 250            | 1,150 | 230                 | 480  | 920 |

```ts
type TaxesDueCategory = {
  category_id: number;
  category: string;
  color: string | null;
  gross: number;
  tax_rate: number;
  expected: number;
  paid: number;
  due: number;
};
type TaxesDueSummary = {
  tax_year: number;
  settled: boolean;
  gross: number;
  expected: number;
  paid: number;
  due: number;
  by_category: TaxesDueCategory[];
  unconverted: UnconvertedSummary; // of the incomes of those categories, their External charges and linked taxes, and the direct taxes
};
```

### `PortfolioValuationService` (new, in `electron/services/portfolio-valuation.ts`)

```ts
type PortfolioScope = { broker_id?: number }; // every broker when left out

snapshot(asOf: string, currency: string, scope?: PortfolioScope): PortfolioSnapshot;
periodSummary(period: DateRange, currency: string, scope?: PortfolioScope): PortfolioPeriodSummary;
allTime(asOf: string, currency: string, scope?: PortfolioScope): PortfolioAllTime;
```

**Average cost.** The investments of the scope dated up to `asOf` are replayed once, by date, buys before sales on
one day, then by id. A stock is one position within the scope: with every broker, the buys of all brokers are one
pool.

- A buy adds its quantity and its converted proceeds to the position: `cost`, and `cost_original` in the currency
  of the trade.
- A sale takes `cost * sold / quantity` out of the position as its basis; `realized_gain` is its converted
  proceeds less that basis. The average cost of what is left does not change. A position that reaches 0 is closed
  and starts again from the next buy.
- A sale of more than the position holds sells what it holds: the rest is named in `oversold` and its part of the
  proceeds is in no gain.
- A trade without a converted amount counts as 0 and is counted in `unconverted`.
- Commissions are not part of the cost: they are fees, reported with the fees.
- The totals of one broker do not add up to the totals of every broker for the cost and the gains, as each scope
  has its own average; quantities and market values do.

**Valuation on a day.** The close of a stock is its latest stored close dated on or before that day, in the trading
currency of the stock, converted by `RateService.storedRate` of that day. `market_value` is
`quantity * close * rate` and `unrealized_gain` is `market_value - cost_basis`. A position that cannot be valued has
a market value of 0 and an entry in `missing_prices` with the first reason that applies: `unverified` (no close, and
the source does not know the stock), `missing_price`, `missing_currency` (the stock has no trading currency),
`missing_rate`.

**Price and FX parts of a gain.** A gain in the report currency is also worked out in the currency of the stock:
`price_gain` is that gain converted at the rate of the sale (of the valuation day for an unrealized gain), and
`fx_gain` is the rest of the gain. Bought 10 at 100 USD at 40 and 10 at 200 USD at 42, sold 5 at 250 USD at 45:
the basis is 31,000, the gain 25,250, of which 22,500 by the price and 2,750 by the rate. Both parts are `null`
when the buys and the sale of a position are not in one currency, or a converted amount is missing.

```ts
type GainParts = { price_gain: number | null; fx_gain: number | null };
type PortfolioPosition = {
  stock_id: number;
  ticker: string;
  asset_class: AssetClass | null;
  status: 'open' | 'closed';
  quantity: number;
  cost_basis: number;
  average_cost: number; // 0 for a closed position
  close: number | null;
  price_date: string | null; // the day of the close used
  price_currency: string | null;
  market_value: number;
  unrealized: GainParts & { gain: number };
  invested: number; // every buy up to the day
  proceeds: number; // every sale up to the day
  realized: GainParts & { gain: number };
};
type PortfolioWarnings = {
  unconverted: UnconvertedSummary;
  oversold: { stock_id: number; ticker: string; date: string; quantity: number }[];
  missing_prices: {
    stock_id: number;
    ticker: string;
    reason: 'unverified' | 'missing_price' | 'missing_currency' | 'missing_rate';
  }[];
};
type PortfolioTotals = { cost_basis: number; market_value: number; unrealized: GainParts & { gain: number } };
type PortfolioSnapshot = PortfolioTotals & PortfolioWarnings & { as_of: string; positions: PortfolioPosition[] }; // open only
type PortfolioPeriodSummary = PortfolioWarnings & {
  period: DateRange;
  start: PortfolioTotals; // the day before `period.from`
  end: PortfolioTotals; // `period.to`
  buys: number;
  sells: number;
  net_added: number; // buys - sells
  realized: GainParts & { gain: number }; // of the sales in the period
  trade_count: number;
  by_broker: { broker_id: number; buys: number; sells: number; trade_count: number }[];
  months: { date: string; cost_basis: number; market_value: number }[]; // the end of each month, the last one `period.to`
};
type PortfolioAllTime = PortfolioTotals &
  PortfolioWarnings & {
    as_of: string;
    positions: PortfolioPosition[]; // open and closed, by ticker
    invested: number;
    proceeds: number;
    realized: GainParts & { gain: number };
  };
```

The warnings of a period are those of its end. Positions are sorted by ticker.

**Known limit.** Stored closes are adjusted for splits and the quantities of the investments are not, so a position
bought before a split is valued too low. Splits are not handled in this release.

### `createServices`

Returns the two new services as `taxesDue` and `portfolio`. Neither is listed in `methods` of `ipc/contract.ts`, and
no new method of `FeeService` or `ExpenseReportService` is: the report that needs one exposes its own.

## Data model

None. No migration.

## Module shape

No new domain. Two new modules next to `expense-reports.ts`, both read-only:

- `electron/services/core/periods.ts`, `electron/services/core/reports.ts`: the helpers and the types above.
- `electron/services/expense-reports.ts`: `trailingMonthlyAverage`; the rest rebuilt on the helpers.
- `electron/services/fees.ts`: `externalAdjustments`, `linkedTaxes`, `linkedCharges`, `transferHiddenFees`; `hiddenFee` keeps its
  rule and takes the fees of a transfer that were read for many at once.
- `electron/services/taxes-due.ts`: `TaxesDueService` over the incomes view, the taxes view, `IncomeCategoryService`,
  `FeeService`, and the clock.
- `electron/services/portfolio-valuation.ts`: `PortfolioValuationService` over the investments view, a
  `DrizzleReadRepository` of `stock_prices`, `StockService`, and `RateService`.
- `electron/services/services.ts`: builds and returns both.
- `tests/performance/report-foundation.large.test.ts`: about 10 years of data (20,000 investments of 50 stocks at 3
  brokers with daily closes, 20,000 incomes with 5,000 External fees, 5,000 transfers between currencies with
  linked fees, 2,000 taxes). Each of `periodSummary` of a year, `allTime`, `transferHiddenFees` of a year,
  `forTaxYear`, `externalAdjustments` of the incomes of a year, and `trailingMonthlyAverage` answers within the
  200 ms of `reports.large.test.ts`.
- Docs: `docs/reports.md` (trailing months, run-rate, runway), `docs/fees.md` (External adjustments, linked taxes,
  hidden fees of a period), `docs/taxes.md` (taxes due), `docs/investments.md` (average cost, valuation, gains, the limit of
  splits).

## Architecture map

`taxes-due` and `portfolio-valuation` join the group `Reports and years` of `docs/architecture/grand-capital.c4`,
with types-only dependencies on the group of `RateService` and on the group of `FeeService`; the pictures are
regenerated.

## Boundaries

- `electron/README.md`, report services: the new modules only read, never convert or fetch, never depend on
  `YearService`, and take every period, year, and day from the caller; the one exception is today, which
  `TaxesDueService` reads from the clock of `createServices` to tell a settled year. They read through `ReadRepository` and other
  services; no SQL.
- `electron/README.md`, fees: `FeeService` stays the only reader of the link of a fee to its record and of the
  hidden fee, so the new reads of fees live there.
- `services/core` stays free of domain services: its new helpers are pure functions and types.
- New rule, written into `electron/README.md`: a calculation several reports share lives in a module of its own in
  `services/` (`taxes-due.ts`, `portfolio-valuation.ts`) and follows the rules of report services. The sentence on
  shared report logic lists `foldTopN` and the run-rate in `core/reports.ts`; grouping by the properties of a domain
  and sorting stay in the report service. The Structure list gets both modules.
- New rule: a shared calculation answers plain values and does not check the report currency; the report service
  that calls it checks its options first. `trailingMonthlyAverage` is a method of a report service and answers a
  `Result`.
