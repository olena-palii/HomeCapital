Status: Approved (2026-12-02)

# Design — Investments Report Backend

## Problem

The Investments report shows what the portfolio is worth and what it did: its holdings by asset class, stock, and
broker, the trades and the dividends of a year, what investing cost in commissions and taxes, its growth across
years, and the return of every position ever held. This release adds only the backend that answers it, on top of
the portfolio valuation of the shared report foundation.

## Public interface

`InvestmentReportService` (new, in `electron/services/investment-reports.ts`), built by `createServices` as
`investmentReports`. Every method takes a default currency and its periods from the caller, only reads, and answers
a `Result` with the issues of its options, as the other report services do.

### What is counted

- **Positions, cost, value, and gains** come from `PortfolioValuationService` as they are: average cost within a
  broker scope, the value at the latest close on or before the day, a gain with its parts of the price and of the
  rate, and its warnings (`unconverted`, `oversold`, `missing_prices`). The report adds no rule to them.
- **Groups.** A report groups the positions by `asset_class`, `stock`, or `broker`. By asset class and by stock the
  positions are of every broker as one pool; a stock without an asset class is of the group `unknown`. By broker
  every broker is a scope of its own, so the cost and the gains of the brokers do not add up to the totals; the
  totals are always of every broker as one pool.
- **Buys, sells, net invested** are of the trades dated in the period; net invested is `buys - sells`. The
  **market gain** of a period is the change of the market value less the net invested. The **basis change** is the
  cost basis on the last day less the cost basis on the day before the period.
- **Dividends** are the dividends dated in the period as whole amounts, the gross of the Incomes report: the
  converted amount plus the External charges linked to the dividend.
- **Investment commissions** are the commissions dated in the period with `investment` set, of every type, External
  or on an account, refunds with their sign. One linked to an investment is **trading**; every other one is
  **service**. The average per trade is the trading commissions divided by the number of trades of the period.
- **Investment taxes** are the taxes dated in the period that are linked to a dividend or to an investment, returns
  with their sign. A tax linked to nothing is not one of them.
- **Net dividends** are the dividends less the taxes and the commissions linked to dividends, each by its own date.
- **Whose a fee is.** A fee linked to an investment or a dividend is of the stock and of the broker of that record.
  A fee linked to neither has no stock, and its institution is found by the rule of the Taxes & Fees report (its
  `institution_id`, then that of its account, then External, then Unknown). So a group of stocks or of asset classes
  has only the linked fees, and the service commissions are in the totals and in the rows of institutions only.
- **Hidden fees** of transfers are not in this report.
- **Net return**, all time, is `unrealized + realized + dividends - investment taxes - investment commissions`, and
  its percent is of **invested**: every buy of the positions up to the day.
- A record without a rate into the report currency counts as 0 and is counted in `unconverted`. A row not above zero
  takes no share.

### Methods

- `summary(options: ReportPeriodOptions): Result<InvestmentSummaryReport>`: the portfolio on the last day of the
  period and on the day before it, the change of its value against that day in percent, the number of stocks and of
  brokers held, the trades of the period, the dividends with their year-over-year by `yoyWithRunRate`, the
  commissions and the taxes of investing, and the warnings.
- `holdings(options: HoldingsOptions): Result<HoldingsReport>`: the open positions on the last day of the period by
  the group asked for, largest market value first, then by name, each with what its group did in the period and its
  parts: the brokers of a stock, or the stocks of an asset class or of a broker.
- `monthlyTimeline(options): Result<InvestmentTimelineReport>`: always 12 months, each with its buys and sells, the
  cost basis and the market value of its last day, and its dividends with their taxes; partial and future months
  marked; the averages of the buys and of the dividends per whole month.
- `currencyMix(options): Result<PortfolioCurrencyMixReport>`: the market value of the last day per trading currency
  of the stocks, largest first, with share and the number of stocks.
- `commissions(options): Result<InvestmentCommissionsReport>`: the trading and the service commissions of the
  period, the trades and the average per trade, and a row per institution, largest total first. A trading commission
  is of the broker of its trade.
- `dividends(options): Result<InvestmentDividendsReport>`: the gross, the taxes, and the net dividends of the period,
  their average per whole month and run-rate, and a row per stock, largest gross first.
- `history(options: InvestmentHistoryOptions): Result<InvestmentHistoryPoint[]>`: one point per year of a range,
  oldest first: the cost basis and the market value of its last day (of the last day of `current_period` for the
  current year), the change of the value against the year before, and its buys, sells, dividends, taxes, and
  commissions.
- `allTime(options: AllTimeOptions): Result<InvestmentAllTimeReport>`: every position ever held up to a day, open
  and closed, by the group asked for, largest net return first, with the totals and the net return.
- `totals(period: DateRange, currency: string): InvestmentTotals`: the figures other reports reuse. It answers plain
  values, checks nothing, and is not reachable over IPC.

```ts
type HoldingGroup = 'asset_class' | 'stock' | 'broker';
/** `asset_class`: the class or `unknown`; `stock`: the stock id; `broker`: the institution id. */
type GroupKey = { group: HoldingGroup; key: string; name: string };
type PortfolioPoint = { cost_basis: number; market_value: number; unrealized: Gain; return_percent: number | null };
type DividendAmounts = { gross: number; taxes: number; commissions: number; net: number; count: number };
type InvestmentSummaryReport = ReportPeriodMeta &
  PortfolioWarnings & {
    start: PortfolioPoint; // the day before the period
    end: PortfolioPoint; // the last day
    value_change_percent: number | null; // null when the start value is not above 0
    basis_change: number;
    stocks: number;
    brokers: number;
    buys: number;
    sells: number;
    net_invested: number;
    market_gain: number;
    realized: Gain;
    trade_count: number;
    dividends: DividendAmounts &
      YoyMetrics & { monthly_average: number; net_monthly_average: number; net_annualized: number | null };
    commissions: { total: number; trading: number; service: number; average_per_trade: number | null };
    taxes: number;
  };
type HoldingsOptions = ReportPeriodOptions & { group_by: HoldingGroup };
type HoldingActivity = { buys: number; sells: number; dividends: DividendAmounts; taxes: number; commissions: number };
type HoldingPart = GroupKey & {
  quantity: number | null; // null for a part that is not one stock
  cost_basis: number;
  market_value: number;
  percent: number | null; // of the row
  return_percent: number | null;
};
type HoldingRow = GroupKey &
  PortfolioPoint &
  HoldingActivity & {
    quantity: number | null; // for a stock only
    weight: number | null; // of the market value of every broker as one pool
    asset_class: AssetClass | null; // for a stock
    price_currency: string | null; // for a stock
    close: number | null; // for a stock
    price_date: string | null; // for a stock
    parts: HoldingPart[];
  };
type HoldingsReport = PortfolioWarnings & {
  period: DateRange;
  group_by: HoldingGroup;
  rows: HoldingRow[];
  totals: PortfolioPoint & HoldingActivity;
};
type InvestmentMonthlyPoint = {
  month: number;
  buys: number;
  sells: number;
  cost_basis: number; // of the last day of the month
  market_value: number;
  dividends: number;
  dividend_taxes: number;
  net_dividends: number;
  partial: boolean;
  future: boolean;
};
type InvestmentTimelineReport = ReportPeriodMeta & {
  buys_average: number;
  dividends_average: number;
  points: InvestmentMonthlyPoint[];
};
type PortfolioCurrencyMixReport = {
  as_of: string;
  rows: { currency: string | null; market_value: number; percent: number | null; stocks: number }[];
};
type FeeInstitution = { institution_id: number | null; institution: string; external: boolean };
type InvestmentCommissionsReport = {
  period: DateRange;
  total: number;
  trading: number;
  service: number;
  trading_percent: number | null;
  trade_count: number;
  average_per_trade: number | null;
  rows: (FeeInstitution & {
    trading: number;
    service: number;
    total: number;
    percent: number | null;
    trade_count: number;
    average_per_trade: number | null;
  })[];
  unconverted: UnconvertedSummary;
};
type InvestmentDividendsReport = ReportPeriodMeta &
  DividendAmounts & {
    net_percent: number | null; // of the gross
    net_monthly_average: number;
    net_annualized: number | null;
    rows: (DividendAmounts & { stock_id: number; ticker: string; percent: number | null })[];
    unconverted: UnconvertedSummary;
  };
type InvestmentHistoryOptions = YearRange & { currency: string; current_period?: DateRange };
type InvestmentHistoryPoint = PortfolioPoint & {
  year: number;
  value_change_percent: number | null;
  buys: number;
  sells: number;
  dividends: number;
  taxes: number;
  commissions: number;
  partial: boolean;
};
type AllTimeOptions = { as_of: string; currency: string; group_by: HoldingGroup };
type AllTimeAmounts = {
  invested: number;
  cost_basis: number;
  unrealized: number;
  realized: number;
  dividends: number;
  taxes: number;
  commissions: number;
  net_return: number;
  return_percent: number | null; // of invested; null when it is not above 0
};
type InvestmentAllTimeReport = PortfolioWarnings & {
  as_of: string;
  group_by: HoldingGroup;
  rows: (GroupKey & AllTimeAmounts & { closed: boolean })[]; // closed: every position of the group is sold out
  totals: AllTimeAmounts;
};
type InvestmentTotals = {
  buys: number;
  sells: number;
  net_invested: number;
  commissions: number;
  taxes: number;
  unconverted: UnconvertedSummary;
};
```

Issues: `currency` that is not a default one, a date that is not a day, `from` after `to`, a range of years out of
order, a `group_by` that is not one of the three, each under its field, with the messages of the other reports.

### `PortfolioValuationService` (`electron/services/portfolio-valuation.ts`)

Two reads are added; the rules of the portfolio do not change.

- `totalsOn(days: string[], currency: string, scope?: PortfolioScope): (PortfolioTotals & { date: string })[]`: the
  cost, the value, and the unrealized gain on several days, oldest first, in one pass over the investments. The
  history asks it for the last day of every year.
- `byBroker(asOf: string, currency: string): Map<number, PortfolioAllTime>`: every position ever held of every broker
  with investments, each broker as a scope of its own, in one read of the investments.

### `FeeService` (`electron/services/fees.ts`)

- `investmentFees(period: DateRange, currency: string): InvestmentFees`: the commissions with `investment` set and
  the taxes linked to a dividend or to an investment, dated in the period, each converted at its own date, with the
  record it is linked to.

```ts
type InvestmentFee = {
  kind: 'commission' | 'tax';
  id: number;
  date: string;
  amount: number; // 0 without a rate
  investment_id: number | null;
  dividend_id: number | null;
  institution_id: number | null;
  account_id: number | null;
  external: boolean;
};
type InvestmentFees = { items: InvestmentFee[]; unconverted: UnconvertedSummary };
```

### IPC

`methods` of `ipc/contract.ts` gains `investmentReports`: `summary`, `holdings`, `monthlyTimeline`, `currencyMix`,
`commissions`, `dividends`, `history`, `allTime`.

## Data model

None. No migration.

## Module shape

No new domain: a report service next to the other report services.

- `electron/services/investment-reports.ts`: `InvestmentReportService` over the investments view, the dividends
  view, `PortfolioValuationService`, `FeeService`, `StockService`, `InstitutionService`, `AccountService`, and
  `CurrencyService`.
- `electron/services/portfolio-valuation.ts`, `electron/services/fees.ts`: the reads above.
- `electron/services/services.ts`, `electron/services/index.ts`, `electron/ipc/contract.ts`: build it, export its
  types, list its methods.
- `tests/unit/investment-reports/`: its suites, through `createServices`; `tests/unit/portfolio/` and
  `tests/unit/fees/` get the suites of the two services' new reads.
- `tests/unit/reports-crosscheck/investments.crosscheck.test.ts`: the gross dividends against the dividends of
  `IncomeReportService.totals`; the totals of the summary against `PortfolioValuationService.periodSummary`; `totals`
  against the summary; the last month of the timeline and the last year of the history against the summary.
- `tests/performance/investment-reports.large.test.ts`: 10 years of data (5,000 investments of 50 stocks at 3
  brokers, daily prices, 5,000 dividends, 5,000 fees). Every method of a year, and `history` and `allTime` of all
  the years, answer within 200 ms.
- Docs: `docs/reports.md` gets the investment reports; `docs/investments.md` and `docs/fees.md` the new reads.

## Architecture map

`investment-reports` joins the group `Reports and years` of `docs/architecture/grand-capital.c4`, with dependencies
on `portfolio-valuation` and the group of `FeeService`; the pictures are regenerated.

## Boundaries

- `electron/README.md`, report services: it only reads, never converts or fetches, takes every period and day from
  the caller, and never depends on `YearService`.
- `electron/README.md`, shared calculations: the cost, the value, and the gains come only from
  `PortfolioValuationService`; the report never replays the investments itself.
- `electron/README.md`, fees: the link of a fee to its record is read only by `FeeService`, so the report gets the
  fees of investing with their records from `investmentFees` and the External charges of dividends from
  `linkedCharges`.
- One owner of a shared figure: the gross dividends are of `IncomeReportService`; the net invested, the commissions,
  and the taxes of investing are owned here and given to the Cash Flow report through `totals`; the value of the
  portfolio stays with `PortfolioValuationService`, which the Capital report reads directly.
  `tests/unit/reports-crosscheck` checks that the reports agree.
- `electron/README.md`, IPC: listed methods take and return plain data, so `totals` is not listed.
