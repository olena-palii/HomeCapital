import {
  commissionInstitution,
  currencyIssues,
  dateIssues,
  divide,
  errorFormat,
  historyIssues,
  institutionKey,
  institutionOf,
  mergeUnconverted,
  monthEnd,
  percentage,
  periodReportIssues,
  positiveSum,
  previousCalendarYear,
  reportPeriodMeta,
  balanceGrowth,
  flowGrowth,
  shareOf,
  totalsKey,
  totalsKeyOf,
  yearBounds,
  yearsInRange,
  yoyWithRunRate,
} from './core';
import type {
  DateRange,
  FeeInstitution,
  Issue,
  ReportPeriodMeta,
  ReportPeriodOptions,
  Result,
  TotalsBy,
  UnconvertedSummary,
  YearRange,
  YoyMetrics,
} from './core';
import type { AccountService } from './accounts';
import type { CurrencyService } from './currencies';
import type { DividendListRow } from './dividends';
import type { FeeService, InvestmentFee } from './fees';
import type { InstitutionService } from './institutions';
import type { InvestmentListRow } from './investments';
import type { AssetClass, ReadRepository } from '@db';
import { addGains } from './portfolio-valuation';
import type {
  Gain,
  PortfolioPosition,
  PortfolioTotals,
  PortfolioValuationService,
  PortfolioWarnings,
} from './portfolio-valuation';
import type { StockService } from './stocks';

export type PortfolioPoint = {
  cost_basis: number;
  market_value: number;
  unrealized: Gain;
  return_percent: number | null;
};

export type InvestmentSummaryReport = ReportPeriodMeta &
  PortfolioWarnings & {
    start: PortfolioPoint;
    end: PortfolioPoint;
    value_change_percent: number | null;
    basis_change: number;
    structure_percent: number | null;
    basis_change_percent: number | null;
    buys: number;
    sells: number;
    net_invested: number;
    market_gain: number;
    realized: Gain;
    trade_count: number;
    stocks: number;
    brokers: number;
    dividends: DividendAmounts & YoyMetrics & DividendPace;
    commissions: { total: number; trading: number; service: number; average_per_trade: number | null };
    taxes: number;
  };

export type DividendAmounts = {
  gross: number;
  taxes: number;
  commissions: number;
  net: number;
  count: number;
};

export type DividendPace = {
  monthly_average: number;
  net_monthly_average: number;
  net_annualized: number | null;
};

export type InvestmentDividendsReport = ReportPeriodMeta &
  DividendAmounts &
  Omit<DividendPace, 'monthly_average'> & {
    net_percent: number | null;
    rows: (DividendAmounts & {
      stock_id: number;
      ticker: string;
      percent: number | null;
    })[];
    unconverted: UnconvertedSummary;
  };

export type InvestmentCommissionsReport = {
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

export type HoldingGroup = 'asset_class' | 'stock' | 'broker';
const HOLDING_GROUPS: readonly HoldingGroup[] = ['asset_class', 'stock', 'broker'];

export type GroupKey = { group: HoldingGroup; key: string; name: string };

export type HoldingsOptions = ReportPeriodOptions & { group_by: HoldingGroup };

export type HoldingActivity = {
  buys: number;
  sells: number;
  dividends: DividendAmounts;
  taxes: number;
  commissions: number;
};

export type HoldingPart = GroupKey & {
  quantity: number | null;
  cost_basis: number;
  market_value: number;
  percent: number | null;
  return_percent: number | null;
};

export type HoldingRow = GroupKey &
  PortfolioPoint &
  HoldingActivity & {
    quantity: number | null;
    weight: number | null;
    asset_class: AssetClass | null;
    price_currency: string | null;
    close: number | null;
    price_date: string | null;
    parts: HoldingPart[];
  };

export type HoldingsReport = PortfolioWarnings & {
  period: DateRange;
  group_by: HoldingGroup;
  rows: HoldingRow[];
  totals: PortfolioPoint & HoldingActivity;
};

export type InvestmentMonthlyPoint = {
  month: number;
  buys: number;
  sells: number;
  cost_basis: number;
  market_value: number;
  unrealized: number;
  dividends: number;
  dividend_taxes: number;
  net_dividends: number;
  partial: boolean;
  future: boolean;
};

export type InvestmentTimelineReport = ReportPeriodMeta & {
  buys_average: number;
  dividends_average: number;
  points: InvestmentMonthlyPoint[];
};

export type PortfolioCurrencyMixReport = {
  as_of: string;
  rows: {
    currency: string | null;
    market_value: number;
    percent: number | null;
    stocks: number;
  }[];
};

export type InvestmentHistoryOptions = YearRange & {
  currency: string;
  current_period?: DateRange;
};

export type InvestmentHistoryPoint = PortfolioPoint & {
  year: number;
  value_change_percent: number | null;
  buys: number;
  sells: number;
  dividends: number;
  taxes: number;
  commissions: number;
  partial: boolean;
};

export type InvestmentTrendKey = 'market_value' | 'cost_basis' | 'dividends' | 'commissions';
const TREND_KEYS: readonly InvestmentTrendKey[] = ['market_value', 'cost_basis', 'dividends', 'commissions'];

export type InvestmentTrendRow = {
  key: InvestmentTrendKey;
  growth_percent: number | null;
  points: { year: number; amount: number; partial: boolean }[];
};

export type InvestmentTrendsOptions = InvestmentHistoryOptions & { selected_year: number };

export type InvestmentTrends = { rows: InvestmentTrendRow[] };

export type AllTimeOptions = { as_of: string; currency: string; group_by: HoldingGroup };

export type AllTimeAmounts = {
  invested: number;
  cost_basis: number;
  unrealized: number;
  realized: number;
  dividends: number;
  taxes: number;
  commissions: number;
  net_return: number;
  return_percent: number | null;
};

export type AllTimeTotals = AllTimeAmounts & {
  fees: number;
  unrealized_percent: number | null;
  realized_percent: number | null;
  dividends_percent: number | null;
  taxes_percent: number | null;
  commissions_percent: number | null;
  fees_percent: number | null;
};

export type InvestmentAllTimeReport = PortfolioWarnings & {
  as_of: string;
  group_by: HoldingGroup;
  rows: (GroupKey &
    AllTimeAmounts & {
      closed: boolean;
    })[];
  totals: AllTimeTotals;
};

export type InvestmentTotals = {
  buys: number;
  sells: number;
  net_invested: number;
  commissions: number;
  taxes: number;
  unconverted: UnconvertedSummary;
  unconverted_trades: UnconvertedSummary;
};

type TradeRecord = {
  id: number;
  date: string;
  stock_id: number;
  broker_id: number;
  operation: 'buy' | 'sell';
  amount: number;
};

type Activity = {
  trades: TradeRecord[];
  dividends: DividendRecord[];
  fees: FeeRecord[];
  unconverted: UnconvertedSummary;
};

type DividendRecord = {
  id: number;
  date: string;
  stock_id: number;
  broker_id: number;
  gross: number;
  converted: boolean;
};

type FeeRecord = InvestmentFee & {
  stock_id: number | null;
  owner: FeeInstitution;
};

type Holder = { stock_id: number; broker_id: number };

const BEFORE_EVERY_RECORD = '0000-01-01';

const SQLITE_SAFE_IDS_PER_READ = 500;

export class InvestmentReportService {
  constructor(
    private readonly investmentsView: ReadRepository<InvestmentListRow>,
    private readonly dividendsView: ReadRepository<DividendListRow>,
    private readonly portfolio: PortfolioValuationService,
    private readonly fees: FeeService,
    private readonly stocks: StockService,
    private readonly institutions: InstitutionService,
    private readonly accounts: AccountService,
    private readonly currencies: CurrencyService,
  ) {}

  summary(options: ReportPeriodOptions): Result<InvestmentSummaryReport> {
    const issues = this.periodIssues(options);
    if (issues.length > 0) return { ok: false, issues };
    const meta = reportPeriodMeta(options);
    const portfolio = this.portfolio.periodSummary(meta.period, options.currency);
    const dividends = this.dividendRecords(meta.period, options.currency);
    const fees = this.feeRecords(meta.period, options.currency);
    const amounts = dividendAmounts(dividends.items, fees);
    const pace = dividendPace(meta, dividends.items, fees);
    const split = commissionSplit(fees);
    const yoy = yoyWithRunRate({
      total: amounts.gross,
      wholeTotal: pace.monthly_average * meta.whole_months.months,
      wholeMonths: meta.whole_months.months,
      isPartial: meta.is_partial,
      previousYearTotal: dividendAmounts(
        this.dividendRecords(previousCalendarYear(meta.period), options.currency).items,
        [],
      ).gross,
    });
    const start = pointOf(portfolio.start);
    const end = pointOf(portfolio.end);
    const basisChange = end.cost_basis - start.cost_basis;
    const structure_percent =
      end.unrealized.gain < 0 ? shareOf(end.market_value, end.cost_basis) : shareOf(end.cost_basis, end.market_value);
    const basis_change_percent =
      basisChange < 0 ? shareOf(end.cost_basis, start.cost_basis) : shareOf(start.cost_basis, end.cost_basis);
    return {
      ok: true,
      data: {
        ...meta,
        start,
        end,
        value_change_percent:
          start.market_value > 0 ? percentage(end.market_value - start.market_value, start.market_value) : null,
        basis_change: basisChange,
        structure_percent,
        basis_change_percent,
        buys: portfolio.buys,
        sells: portfolio.sells,
        net_invested: portfolio.net_added,
        market_gain: end.market_value - start.market_value - portfolio.net_added,
        realized: portfolio.realized,
        trade_count: portfolio.trade_count,
        stocks: portfolio.held.stocks,
        brokers: portfolio.held.brokers,
        dividends: { ...amounts, ...yoy, ...pace },
        commissions: { ...split, average_per_trade: perTrade(split.trading, portfolio.trade_count) },
        taxes: taxesOf(fees),
        unconverted: mergeUnconverted([
          portfolio.unconverted,
          dividends.unconverted,
          feesUnconverted(fees, dividends.items),
        ]),
        oversold: portfolio.oversold,
        missing_prices: portfolio.missing_prices,
      },
    };
  }

  holdings(options: HoldingsOptions): Result<HoldingsReport> {
    const issues = [...this.periodIssues(options), ...groupIssues(options.group_by)];
    if (issues.length > 0) return { ok: false, issues };
    const { currency } = options;
    const period = { from: options.from, to: options.to };
    const snapshot = this.portfolio.snapshot(period.to, currency);
    const pool = snapshot.market_value;
    const activity = this.activity(period, currency);
    const classOf = new Map(this.stocks.choices().map((stock) => [stock.id, stock.asset_class ?? UNKNOWN_CLASS]));
    const brokersOf = () => {
      const names = this.institutionNames();
      return [...this.portfolio.byBroker(period.to, currency)].map(([brokerId, scope]) => ({
        key: { group: 'broker' as const, key: String(brokerId), name: names.get(brokerId) ?? '' },
        point: pointOf(scope),
        positions: scope.positions.filter((position) => position.status === 'open'),
      }));
    };
    const row = (key: GroupKey, point: PortfolioPoint, done: HoldingActivity, parts: PartInput[]): HoldingRow => ({
      ...key,
      ...point,
      ...done,
      ...notAStock(),
      weight: shareOf(point.market_value, pool),
      parts: partsOf(point.market_value, parts),
    });
    const stockParts = (positions: PortfolioPosition[]) =>
      positions.map((position) => ({ ...stockKey(position), quantity: position.quantity, ...pointOf(position) }));
    const stockRows = () => {
      const brokers = brokersOf();
      return snapshot.positions.map((position) => ({
        ...row(
          stockKey(position),
          pointOf(position),
          activityOf(activity, (one) => one.stock_id === position.stock_id),
          brokers.flatMap(({ key, positions }) =>
            positions
              .filter((held) => held.stock_id === position.stock_id)
              .map((held) => ({ ...key, quantity: held.quantity, ...pointOf(held) })),
          ),
        ),
        quantity: position.quantity,
        asset_class: position.asset_class,
        price_currency: position.price_currency,
        close: position.close,
        price_date: position.price_date,
      }));
    };
    const classRows = () => {
      const byClass = new Map<string, PortfolioPosition[]>();
      for (const position of snapshot.positions) {
        const key = position.asset_class ?? UNKNOWN_CLASS;
        byClass.set(key, [...(byClass.get(key) ?? []), position]);
      }
      return [...byClass].map(([key, positions]) =>
        row(
          { group: 'asset_class', key, name: key },
          sumPoints(positions.map(pointOf)),
          activityOf(activity, (one) => one.stock_id !== null && classOf.get(one.stock_id) === key),
          stockParts(positions),
        ),
      );
    };
    const brokerRows = () =>
      brokersOf()
        .filter(({ positions }) => positions.length > 0)
        .map(({ key, point, positions }) =>
          row(
            key,
            point,
            activityOf(activity, (one) => one.broker_id === Number(key.key)),
            stockParts(positions),
          ),
        );
    const rows = { stock: stockRows, asset_class: classRows, broker: brokerRows }[options.group_by]();
    return {
      ok: true,
      data: {
        period,
        group_by: options.group_by,
        rows: rows.sort(byValue),
        totals: { ...pointOf(snapshot), ...activityOf(activity, () => true) },
        unconverted: mergeUnconverted([snapshot.unconverted, activity.unconverted]),
        oversold: snapshot.oversold,
        missing_prices: snapshot.missing_prices,
      },
    };
  }

  monthlyTimeline(options: ReportPeriodOptions): Result<InvestmentTimelineReport> {
    const issues = this.periodIssues(options);
    if (issues.length > 0) return { ok: false, issues };
    const meta = reportPeriodMeta(options);
    const { period } = meta;
    const activity = this.activity(period, options.currency);
    const year = period.from.slice(0, 4);
    const months = Array.from({ length: 12 }, (_, index) => {
      const start = `${year}-${String(index + 1).padStart(2, '0')}-01`;
      const end = monthEnd(start);
      return { month: index + 1, start, end, day: end < period.to ? end : period.to };
    });
    const present = months.filter((month) => month.start <= period.to);
    const valued = new Map(
      this.portfolio
        .totalsOn(
          present.map((month) => month.day),
          options.currency,
        )
        .map((totals) => [totals.date, totals]),
    );
    const points = months.map(({ month, start, end, day }) => {
      const future = start > period.to;
      const done = activityOf(inRange(activity, { from: start, to: end }), () => true);
      const totals = future ? undefined : valued.get(day);
      return {
        month,
        buys: done.buys,
        sells: done.sells,
        cost_basis: totals?.cost_basis ?? 0,
        market_value: totals?.market_value ?? 0,
        unrealized: totals?.unrealized.gain ?? 0,
        dividends: done.dividends.gross,
        dividend_taxes: done.dividends.taxes,
        net_dividends: done.dividends.net,
        partial: !future && period.to < end,
        future,
      };
    });
    const whole = activityOf(inRange(activity, meta.whole_months), () => true);
    return {
      ok: true,
      data: {
        ...meta,
        buys_average: divide(whole.buys, meta.whole_months.months),
        dividends_average: divide(whole.dividends.gross, meta.whole_months.months),
        points,
      },
    };
  }

  currencyMix(options: ReportPeriodOptions): Result<PortfolioCurrencyMixReport> {
    const issues = this.periodIssues(options);
    if (issues.length > 0) return { ok: false, issues };
    const snapshot = this.portfolio.snapshot(options.to, options.currency);
    const byCurrency = new Map<string | null, { currency: string | null; market_value: number; stocks: number }>();
    for (const position of snapshot.positions) {
      const row = byCurrency.get(position.price_currency) ?? {
        currency: position.price_currency,
        market_value: 0,
        stocks: 0,
      };
      row.market_value += position.market_value;
      row.stocks += 1;
      byCurrency.set(position.price_currency, row);
    }
    const rows = [...byCurrency.values()]
      .map((row) => ({ ...row, percent: shareOf(row.market_value, snapshot.market_value) }))
      .sort(
        (a, b) =>
          b.market_value - a.market_value ||
          Number(a.currency === null) - Number(b.currency === null) ||
          (a.currency ?? '').localeCompare(b.currency ?? ''),
      )
      .map(({ currency, market_value, percent, stocks }) => ({ currency, market_value, percent, stocks }));
    return { ok: true, data: { as_of: options.to, rows } };
  }

  commissions(options: ReportPeriodOptions): Result<InvestmentCommissionsReport> {
    const issues = this.periodIssues(options);
    if (issues.length > 0) return { ok: false, issues };
    const period = { from: options.from, to: options.to };
    const fees = this.feeRecords(period, options.currency);
    const split = commissionSplit(fees);
    const trades = this.tradeCounts(period, options.currency);
    const trade_count = [...trades.values()].reduce((sum, count) => sum + count, 0);
    return {
      ok: true,
      data: {
        period,
        ...split,
        trading_percent: split.total > 0 ? percentage(split.trading, split.total) : null,
        trade_count,
        average_per_trade: perTrade(split.trading, trade_count),
        rows: commissionRows(fees, trades),
        unconverted: feesUnconverted(fees, [], (fee) => fee.kind === 'commission'),
      },
    };
  }

  dividends(options: ReportPeriodOptions): Result<InvestmentDividendsReport> {
    const issues = this.periodIssues(options);
    if (issues.length > 0) return { ok: false, issues };
    const meta = reportPeriodMeta(options);
    const { items, unconverted } = this.dividendRecords(meta.period, options.currency);
    const fees = this.feeRecords(meta.period, options.currency);
    const totals = dividendAmounts(items, fees);
    const pace = dividendPace(meta, items, fees);
    const tickers = this.tickers();
    const stockIds = new Set([
      ...items.map((item) => item.stock_id),
      ...fees.flatMap((fee) => (fee.dividend_id !== null && fee.stock_id !== null ? [fee.stock_id] : [])),
    ]);
    const amounts = [...stockIds].map((stockId) => ({
      stock_id: stockId,
      ticker: tickers.get(stockId) ?? '',
      ...dividendAmounts(
        items.filter((item) => item.stock_id === stockId),
        fees.filter((fee) => fee.stock_id === stockId),
      ),
    }));
    const base = positiveSum(amounts.map((row) => row.gross));
    const rows = amounts
      .map((row) => ({ ...row, percent: shareOf(row.gross, base) }))
      .sort((a, b) => b.gross - a.gross || a.ticker.localeCompare(b.ticker));
    return {
      ok: true,
      data: {
        ...meta,
        ...totals,
        net_percent: totals.gross > 0 ? percentage(totals.net, totals.gross) : null,
        net_monthly_average: pace.net_monthly_average,
        net_annualized: pace.net_annualized,
        rows,
        unconverted: mergeUnconverted([unconverted, feesUnconverted(fees, items, (fee) => fee.dividend_id !== null)]),
      },
    };
  }

  history(options: InvestmentHistoryOptions): Result<InvestmentHistoryPoint[]> {
    const issues = historyIssues(options, this.currencies.defaultCodes());
    if (issues.length > 0) return { ok: false, issues };
    const current = options.current_period;
    const lastDay = (year: number) =>
      current && Number(current.to.slice(0, 4)) === year ? current.to : `${year}-12-31`;
    const years = yearsInRange(options);
    const valued = this.portfolio.totalsOn([`${options.from - 1}-12-31`, ...years.map(lastDay)], options.currency);
    const totalsOf = new Map(valued.map((totals) => [totals.date, totals]));
    const range = { from: yearBounds(options.from).from, to: yearBounds(options.to).to };
    const activity = this.activityWithoutTrades(range, options.currency);
    const partialYear = years.find((year) => lastDay(year) < `${year}-12-31`);
    const traded = this.investmentsView.sum({
      filter: { currency: options.currency },
      ranges: [{ column: 'date', gte: range.from, lte: range.to }],
      ...(partialYear === undefined
        ? {}
        : {
            anyOf: [
              [
                { ranges: [{ column: 'date' as const, lte: lastDay(partialYear) }] },
                { ranges: [{ column: 'date' as const, gte: `${partialYear + 1}-01-01` }] },
              ],
            ],
          }),
      column: 'amount',
      groupBy: ['operation'],
      yearOf: 'date',
    });
    const tradedIn = (year: number, operation: TradeRecord['operation']) =>
      traded
        .filter((group) => group.year === year && group.operation === operation)
        .reduce((sum, group) => sum + (group.sum ?? 0), 0);
    let previous = totalsOf.get(`${options.from - 1}-12-31`)?.market_value ?? 0;
    const points = years.map((year) => {
      const day = lastDay(year);
      const point = pointOf(totalsOf.get(day) ?? emptyTotals());
      const value_change_percent = previous > 0 ? percentage(point.market_value - previous, previous) : null;
      previous = point.market_value;
      const done = activityOf(inRange(activity, { from: yearBounds(year).from, to: day }), () => true);
      return {
        year,
        ...point,
        value_change_percent,
        buys: tradedIn(year, 'buy'),
        sells: tradedIn(year, 'sell'),
        dividends: done.dividends.gross,
        taxes: done.taxes,
        commissions: done.commissions,
        partial: day < `${year}-12-31`,
      };
    });
    return { ok: true, data: points };
  }

  trends(options: InvestmentTrendsOptions): Result<InvestmentTrends> {
    const history = this.history(options);
    if (!history.ok) return history;
    const rows = TREND_KEYS.map((key) => {
      const points = history.data.map((point) => ({
        year: point.year,
        amount: point[key],
        partial: point.partial,
      }));
      const growth = key === 'market_value' || key === 'cost_basis' ? balanceGrowth : flowGrowth;
      return { key, growth_percent: growth(points, options.selected_year), points };
    });
    return { ok: true, data: { rows } };
  }

  allTime(options: AllTimeOptions): Result<InvestmentAllTimeReport> {
    const issues = [
      ...currencyIssues(options.currency, this.currencies.defaultCodes()),
      ...dateIssues('as_of', options.as_of),
      ...groupIssues(options.group_by),
    ];
    if (issues.length > 0) return { ok: false, issues };
    const { as_of, currency } = options;
    const pool = this.portfolio.allTime(as_of, currency);
    const activity = this.activityWithoutTrades({ from: BEFORE_EVERY_RECORD, to: as_of }, currency);
    const row = (key: GroupKey, positions: PortfolioPosition[], inGroup: (record: Whose) => boolean) => ({
      ...key,
      ...allTimeAmounts(positions, activityOf(activity, inGroup)),
      closed: positions.every((position) => position.status === 'closed'),
    });
    const stockRows = () =>
      pool.positions.map((position) =>
        row(stockKey(position), [position], (one) => one.stock_id === position.stock_id),
      );
    const classRows = () => {
      const classOf = new Map(this.stocks.choices().map((stock) => [stock.id, stock.asset_class ?? UNKNOWN_CLASS]));
      const byClass = new Map<string, PortfolioPosition[]>();
      for (const position of pool.positions) {
        const key = position.asset_class ?? UNKNOWN_CLASS;
        byClass.set(key, [...(byClass.get(key) ?? []), position]);
      }
      return [...byClass].map(([key, positions]) =>
        row(
          { group: 'asset_class', key, name: key },
          positions,
          (one) => one.stock_id !== null && classOf.get(one.stock_id) === key,
        ),
      );
    };
    const brokerRows = () => {
      const names = this.institutionNames();
      return [...this.portfolio.byBroker(as_of, currency)].map(([brokerId, scope]) =>
        row(
          { group: 'broker', key: String(brokerId), name: names.get(brokerId) ?? '' },
          scope.positions,
          (one) => one.broker_id === brokerId,
        ),
      );
    };
    const rows = { stock: stockRows, asset_class: classRows, broker: brokerRows }
      [options.group_by]()
      .sort((a, b) => b.net_return - a.net_return || a.name.localeCompare(b.name));
    return {
      ok: true,
      data: {
        as_of,
        group_by: options.group_by,
        rows,
        totals: allTimeTotals(
          pool.positions,
          activityOf(activity, () => true),
        ),
        unconverted: mergeUnconverted([pool.unconverted, activity.unconverted]),
        oversold: pool.oversold,
        missing_prices: pool.missing_prices,
      },
    };
  }

  totals(period: DateRange, currency: string): InvestmentTotals {
    const groups = this.investmentsView.sum({
      filter: { currency },
      ranges: [{ column: 'date', gte: period.from, lte: period.to }],
      column: 'amount',
      groupBy: ['operation', 'original_currency'],
    });
    return investmentTotals(groups, this.fees.investmentFees({ from: period.from, to: period.to }, currency).items);
  }

  totalsBy(period: DateRange, currency: string, by: TotalsBy): Map<string, InvestmentTotals> {
    const groups = this.investmentsView.sum({
      filter: { currency },
      ranges: [{ column: 'date', gte: period.from, lte: period.to }],
      column: 'amount',
      groupBy: ['operation', 'original_currency'],
      yearOf: 'date',
      monthOf: 'date',
    });
    const fees = this.fees.investmentFees({ from: period.from, to: period.to }, currency).items;
    const byKey = new Map<string, { groups: typeof groups; fees: InvestmentFee[] }>();
    const entry = (key: string) => {
      const found = byKey.get(key) ?? { groups: [], fees: [] };
      byKey.set(key, found);
      return found;
    };
    for (const group of groups) entry(totalsKeyOf(by, group.year ?? 0, group.month ?? 0)).groups.push(group);
    for (const fee of fees) entry(totalsKey(by, fee.date)).fees.push(fee);
    return new Map(
      [...byKey]
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([key, found]) => [key, investmentTotals(found.groups, found.fees)]),
    );
  }

  private activity(period: DateRange, currency: string): Activity {
    return this.readActivity(period, currency, this.tradeRecords(period, currency));
  }

  private activityWithoutTrades(period: DateRange, currency: string): Activity {
    return this.readActivity(period, currency, []);
  }

  private tradeRecords(period: DateRange, currency: string): TradeRecord[] {
    return this.investmentsView
      .export({
        selection: { filter: { currency }, ranges: [{ column: 'date', gte: period.from, lte: period.to }] },
        sort: [
          { column: 'date', order: 'asc' },
          { column: 'id', order: 'asc' },
        ],
      })
      .map((row) => ({
        id: row.id,
        date: row.date,
        stock_id: row.stock_id,
        broker_id: row.broker_id,
        operation: row.operation,
        amount: row.amount ?? 0,
      }));
  }

  private readActivity(period: DateRange, currency: string, trades: TradeRecord[]): Activity {
    const dividends = this.dividendRecords(period, currency);
    const fees = this.feeRecords(period, currency, { trades, dividends: dividends.items });
    return {
      trades,
      dividends: dividends.items,
      fees: fees,
      unconverted: mergeUnconverted([dividends.unconverted, feesUnconverted(fees, dividends.items)]),
    };
  }

  private feeRecords(
    period: DateRange,
    currency: string,
    alreadyRead: { trades?: TradeRecord[]; dividends?: DividendRecord[] } = {},
  ): FeeRecord[] {
    const fees = this.fees.investmentFees(period, currency);
    const holdersReadingMissing = (
      key: 'investment_id' | 'dividend_id',
      records: (Holder & { id: number })[],
      view: ReadRepository<InvestmentListRow> | ReadRepository<DividendListRow>,
    ) => {
      const found = new Map<number, Holder>(records.map((record) => [record.id, record]));
      const missing = fees.items.flatMap((fee) => {
        const id = fee[key];
        return id === null || found.has(id) ? [] : [id];
      });
      for (const [id, holder] of holdersOf(view, missing, currency)) found.set(id, holder);
      return found;
    };
    const trades = holdersReadingMissing('investment_id', alreadyRead.trades ?? [], this.investmentsView);
    const dividends = holdersReadingMissing('dividend_id', alreadyRead.dividends ?? [], this.dividendsView);
    const names = this.institutionNames();
    const institutionOfAccount = new Map(
      this.accounts.choices().map((account) => [account.id, account.institution_id]),
    );
    const items = fees.items.map((fee) => {
      const holder =
        (fee.investment_id !== null ? trades.get(fee.investment_id) : undefined) ??
        (fee.dividend_id !== null ? dividends.get(fee.dividend_id) : undefined);
      if (holder) return { ...fee, stock_id: holder.stock_id, owner: institutionOf(holder.broker_id, names) };
      return { ...fee, stock_id: null, owner: commissionInstitution(fee, names, institutionOfAccount) };
    });
    return items;
  }

  private dividendRecords(
    period: DateRange,
    currency: string,
  ): { items: DividendRecord[]; unconverted: UnconvertedSummary } {
    const rows = this.dividendsView.export({
      selection: { filter: { currency }, ranges: [{ column: 'date', gte: period.from, lte: period.to }] },
      sort: [
        { column: 'date', order: 'asc' },
        { column: 'id', order: 'asc' },
      ],
    });
    const charges = this.fees.externalAdjustments(
      'dividends',
      rows.map((row) => row.id),
      currency,
    );
    const items = rows.map((row) => ({
      id: row.id,
      date: row.date,
      stock_id: row.stock_id,
      broker_id: row.broker_id,
      gross: (row.amount ?? 0) + (charges.adjustments.get(row.id) ?? 0),
      converted: row.amount !== null,
    }));
    const unconverted = mergeUnconverted([
      unconvertedOf(rows.filter((row) => row.amount === null).map((row) => row.original_currency)),
      charges.unconverted,
    ]);
    return { items, unconverted };
  }

  private tradeCounts(period: DateRange, currency: string): Map<number, number> {
    const groups = this.investmentsView.sum({
      filter: { currency },
      ranges: [{ column: 'date', gte: period.from, lte: period.to }],
      column: 'amount',
      groupBy: ['broker_id'],
    });
    return new Map(groups.map((group) => [group.broker_id, group.count]));
  }

  private institutionNames(): Map<number, string> {
    return new Map(this.institutions.choices().map((institution) => [institution.id, institution.name]));
  }

  private tickers(): Map<number, string> {
    return new Map(this.stocks.choices().map((stock) => [stock.id, stock.ticker]));
  }

  private periodIssues(options: ReportPeriodOptions): Issue[] {
    return periodReportIssues(options, this.currencies.defaultCodes());
  }
}

function pointOf(totals: PortfolioTotals): PortfolioPoint {
  return {
    cost_basis: totals.cost_basis,
    market_value: totals.market_value,
    unrealized: totals.unrealized,
    return_percent: totals.cost_basis > 0 ? percentage(totals.unrealized.gain, totals.cost_basis) : null,
  };
}

function unconvertedOf(currencies: string[]): UnconvertedSummary {
  return { count: currencies.length, currencies: [...new Set(currencies)].sort((a, b) => a.localeCompare(b)) };
}

function holdersOf(
  view: ReadRepository<InvestmentListRow> | ReadRepository<DividendListRow>,
  ids: number[],
  rowPerRecordCurrency: string,
): Map<number, Holder> {
  const unique = [...new Set(ids)];
  const holders = new Map<number, Holder>();
  for (let i = 0; i < unique.length; i += SQLITE_SAFE_IDS_PER_READ) {
    const rows = (view as ReadRepository<{ id: number; currency: string } & Holder>).export({
      selection: {
        filter: { currency: rowPerRecordCurrency },
        oneOf: [{ column: 'id', values: unique.slice(i, i + SQLITE_SAFE_IDS_PER_READ) }],
      },
      sort: [{ column: 'id', order: 'asc' }],
    });
    for (const row of rows) holders.set(row.id, { stock_id: row.stock_id, broker_id: row.broker_id });
  }
  return holders;
}

function dividendAmounts(dividends: DividendRecord[], fees: FeeRecord[]): DividendAmounts {
  const gross = dividends.reduce((sum, item) => sum + item.gross, 0);
  const ofDividends = fees.filter((fee) => fee.dividend_id !== null);
  const sum = (kind: FeeRecord['kind']) =>
    ofDividends.filter((fee) => fee.kind === kind).reduce((total, fee) => total + fee.amount, 0);
  const taxes = sum('tax');
  const commissions = sum('commission');
  return {
    gross,
    taxes,
    commissions,
    net: gross - taxes - commissions,
    count: dividends.filter((item) => item.converted).length,
  };
}

function dividendPace(meta: ReportPeriodMeta, dividends: DividendRecord[], fees: FeeRecord[]): DividendPace {
  const whole = meta.whole_months;
  const inWhole = (item: { date: string }) => item.date >= whole.from && item.date <= whole.to;
  const amounts = dividendAmounts(dividends.filter(inWhole), fees.filter(inWhole));
  const net_monthly_average = divide(amounts.net, whole.months);
  return {
    monthly_average: divide(amounts.gross, whole.months),
    net_monthly_average,
    net_annualized: meta.is_partial ? net_monthly_average * 12 : null,
  };
}

function isTrading(fee: InvestmentFee): boolean {
  return fee.kind === 'commission' && fee.investment_id !== null;
}

function commissionSplit(fees: InvestmentFee[]): { total: number; trading: number; service: number } {
  let trading = 0;
  let service = 0;
  for (const fee of fees) {
    if (fee.kind !== 'commission') continue;
    if (isTrading(fee)) trading += fee.amount;
    else service += fee.amount;
  }
  return { total: trading + service, trading, service };
}

function perTrade(trading: number, trades: number): number | null {
  return trades > 0 ? trading / trades : null;
}

function commissionRows(fees: FeeRecord[], trades: Map<number, number>): InvestmentCommissionsReport['rows'] {
  const byKey = new Map<string, { owner: FeeInstitution; commissions: FeeRecord[] }>();
  for (const fee of fees) {
    if (fee.kind !== 'commission') continue;
    const entry = byKey.get(institutionKey(fee.owner)) ?? { owner: fee.owner, commissions: [] };
    entry.commissions.push(fee);
    byKey.set(institutionKey(fee.owner), entry);
  }
  const rows = [...byKey.values()].map(({ owner, commissions }) => {
    const split = commissionSplit(commissions);
    const trade_count = owner.institution_id === null ? 0 : (trades.get(owner.institution_id) ?? 0);
    return { ...owner, ...split, trade_count, average_per_trade: perTrade(split.trading, trade_count) };
  });
  const base = positiveSum(rows.map((row) => row.total));
  return rows
    .map((row) => ({ ...row, percent: shareOf(row.total, base) }))
    .sort((a, b) => b.total - a.total || a.institution.localeCompare(b.institution));
}

function investmentTotals(
  groups: {
    operation: TradeRecord['operation'];
    original_currency: string;
    sum: number | null;
    count: number;
    filled: number;
  }[],
  fees: InvestmentFee[],
): InvestmentTotals {
  const sum = (operation: TradeRecord['operation']) =>
    groups.filter((group) => group.operation === operation).reduce((total, group) => total + (group.sum ?? 0), 0);
  const buys = sum('buy');
  const sells = sum('sell');
  const unconvertedGroups = groups.filter((group) => group.count > group.filled);
  const unconverted_trades = mergeUnconverted([
    {
      count: unconvertedGroups.reduce((total, group) => total + group.count - group.filled, 0),
      currencies: unconvertedGroups.map((group) => group.original_currency),
    },
  ]);
  const missing = fees.filter((fee) => !fee.converted);
  return {
    buys,
    sells,
    net_invested: buys - sells,
    commissions: commissionSplit(fees).total,
    taxes: taxesOf(fees),
    unconverted: mergeUnconverted([
      unconverted_trades,
      { count: missing.length, currencies: missing.map((fee) => fee.original_currency) },
    ]),
    unconverted_trades,
  };
}

function taxesOf(fees: InvestmentFee[]): number {
  return fees.reduce((sum, fee) => (fee.kind === 'tax' ? sum + fee.amount : sum), 0);
}

function stockKey(position: Pick<PortfolioPosition, 'stock_id' | 'ticker'>): GroupKey {
  return { group: 'stock', key: String(position.stock_id), name: position.ticker };
}

function byValue(a: GroupKey & { market_value: number }, b: GroupKey & { market_value: number }): number {
  return b.market_value - a.market_value || a.name.localeCompare(b.name);
}

function partsOf(value: number, parts: PartInput[]): HoldingPart[] {
  return parts
    .map((part) => ({
      group: part.group,
      key: part.key,
      name: part.name,
      quantity: part.quantity,
      cost_basis: part.cost_basis,
      market_value: part.market_value,
      percent: shareOf(part.market_value, value),
      return_percent: part.return_percent,
    }))
    .sort(byValue);
}

const UNKNOWN_CLASS = 'unknown';

function sumPoints(points: PortfolioPoint[]): PortfolioPoint {
  return pointOf({
    cost_basis: points.reduce((sum, point) => sum + point.cost_basis, 0),
    market_value: points.reduce((sum, point) => sum + point.market_value, 0),
    unrealized: addGains(points.map((point) => point.unrealized)),
  });
}

function notAStock(): Pick<HoldingRow, 'quantity' | 'asset_class' | 'price_currency' | 'close' | 'price_date'> {
  return { quantity: null, asset_class: null, price_currency: null, close: null, price_date: null };
}

type PartInput = GroupKey & PortfolioPoint & { quantity: number | null };

type Whose = { stock_id: number | null; broker_id: number | null };

function activityOf(activity: Activity, inGroup: (record: Whose) => boolean): HoldingActivity {
  const trades = activity.trades.filter(inGroup);
  const sum = (operation: TradeRecord['operation']) =>
    trades.filter((trade) => trade.operation === operation).reduce((total, trade) => total + trade.amount, 0);
  const fees = activity.fees.filter((fee) => inGroup({ stock_id: fee.stock_id, broker_id: fee.owner.institution_id }));
  return {
    buys: sum('buy'),
    sells: sum('sell'),
    dividends: dividendAmounts(activity.dividends.filter(inGroup), fees),
    taxes: taxesOf(fees),
    commissions: commissionSplit(fees).total,
  };
}

function inRange(activity: Activity, range: DateRange): Activity {
  const within = (record: { date: string }) => record.date >= range.from && record.date <= range.to;
  return {
    trades: activity.trades.filter(within),
    dividends: activity.dividends.filter(within),
    fees: activity.fees.filter(within),
    unconverted: activity.unconverted,
  };
}

function emptyTotals(): PortfolioTotals {
  return { cost_basis: 0, market_value: 0, unrealized: { gain: 0, price_gain: 0, fx_gain: 0 } };
}

function allTimeAmounts(positions: PortfolioPosition[], done: HoldingActivity): AllTimeAmounts {
  const sum = (value: (position: PortfolioPosition) => number) =>
    positions.reduce((total, position) => total + value(position), 0);
  const invested = sum((position) => position.invested);
  const unrealized = sum((position) => position.unrealized.gain);
  const realized = sum((position) => position.realized.gain);
  const net_return = unrealized + realized + done.dividends.gross - done.taxes - done.commissions;
  return {
    invested,
    cost_basis: sum((position) => position.cost_basis),
    unrealized,
    realized,
    dividends: done.dividends.gross,
    taxes: done.taxes,
    commissions: done.commissions,
    net_return,
    return_percent: invested > 0 ? percentage(net_return, invested) : null,
  };
}

function allTimeTotals(positions: PortfolioPosition[], done: HoldingActivity): AllTimeTotals {
  const baseAmounts = allTimeAmounts(positions, done);
  const base = baseAmounts.invested;
  const fees = baseAmounts.taxes + baseAmounts.commissions;
  const pct = (value: number) => (base > 0 ? percentage(value, base) : null);
  return {
    ...baseAmounts,
    fees,
    unrealized_percent: pct(baseAmounts.unrealized),
    realized_percent: pct(baseAmounts.realized),
    dividends_percent: pct(baseAmounts.dividends),
    taxes_percent: pct(baseAmounts.taxes),
    commissions_percent: pct(baseAmounts.commissions),
    fees_percent: pct(fees),
  };
}

function groupIssues(group: HoldingGroup): Issue[] {
  if (HOLDING_GROUPS.includes(group)) return [];
  return [{ field: 'group_by', message: errorFormat('group_by', group, 'asset_class, stock, or broker') }];
}

function feesUnconverted(
  fees: InvestmentFee[],
  dividends: DividendRecord[],
  keep: (fee: InvestmentFee) => boolean = () => true,
): UnconvertedSummary {
  const dividendsNamingTheirCharges = new Set(dividends.map((dividend) => dividend.id));
  const namedWithDividend = (fee: InvestmentFee) =>
    fee.dividend_id !== null &&
    dividendsNamingTheirCharges.has(fee.dividend_id) &&
    fee.external &&
    fee.original_amount > 0;
  return unconvertedOf(
    fees.filter((fee) => keep(fee) && !fee.converted && !namedWithDividend(fee)).map((fee) => fee.original_currency),
  );
}
