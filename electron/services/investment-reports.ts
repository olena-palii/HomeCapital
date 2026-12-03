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
  seriesGrowth,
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
import type {
  Gain,
  PortfolioPosition,
  PortfolioTotals,
  PortfolioValuationService,
  PortfolioWarnings,
} from './portfolio-valuation';
import type { StockService } from './stocks';

/** The cost, the value, and the unrealized gain of open positions, with the gain against the cost. */
export type PortfolioPoint = {
  cost_basis: number;
  market_value: number;
  unrealized: Gain;
  /** The unrealized gain against the cost; `null` when the cost is not above 0. */
  return_percent: number | null;
};

export type InvestmentSummaryReport = ReportPeriodMeta &
  PortfolioWarnings & {
    /** On the day before the period. */
    start: PortfolioPoint;
    /** On the last day of the period. */
    end: PortfolioPoint;
    /** The change of the market value against the start; `null` when the start value is not above 0. */
    value_change_percent: number | null;
    /** The cost on the last day less the cost on the day before the period. */
    basis_change: number;
    /** The left share of Portfolio Structure: cost basis of market value, or market value of cost basis at a loss. */
    structure_percent: number | null;
    /** The left share of the basis bar: prior basis of current basis, or current of prior when reduced. */
    basis_change_percent: number | null;
    /** Of the trades dated in the period. */
    buys: number;
    sells: number;
    /** `buys - sells`. */
    net_invested: number;
    /** The change of the market value less the net invested. */
    market_gain: number;
    /** Of the sales in the period. */
    realized: Gain;
    trade_count: number;
    /** The stocks with an open position on the last day. */
    stocks: number;
    /** The brokers with an open position on the last day. */
    brokers: number;
    /** The year-over-year is of the gross, a partial year by its run-rate. */
    dividends: DividendAmounts & YoyMetrics & DividendPace;
    /** The commissions of investing: trading, service, and the trading ones per trade. */
    commissions: { total: number; trading: number; service: number; average_per_trade: number | null };
    /** The taxes linked to a dividend or to an investment. */
    taxes: number;
  };

/** The dividends of a period: their whole amounts, what was taken of them, and what is left. */
export type DividendAmounts = {
  /** The converted amounts plus the External charges linked to them. */
  gross: number;
  /** The taxes linked to dividends. */
  taxes: number;
  /** The commissions of investing linked to dividends. */
  commissions: number;
  /** `gross - taxes - commissions`. */
  net: number;
  /** The dividends with a rate. */
  count: number;
};

/** The dividends of the whole months of a period per month, and the run-rate of a partial year. */
export type DividendPace = {
  /** The gross of the whole months per month. */
  monthly_average: number;
  /** The net of the whole months per month. */
  net_monthly_average: number;
  /** `net_monthly_average * 12` for a partial year; `null` for a whole year. */
  net_annualized: number | null;
};

export type InvestmentDividendsReport = ReportPeriodMeta &
  DividendAmounts &
  Omit<DividendPace, 'monthly_average'> & {
    /** The net against the gross; `null` when the gross is not above 0. */
    net_percent: number | null;
    /** Largest gross first, then by ticker. */
    rows: (DividendAmounts & {
      stock_id: number;
      ticker: string;
      /** The share of the gross among the stocks above zero; `null` for a stock below zero. */
      percent: number | null;
    })[];
    unconverted: UnconvertedSummary;
  };

export type InvestmentCommissionsReport = {
  period: DateRange;
  /** The commissions of investing: with `investment` set, of every type, External or on an account. */
  total: number;
  /** The commissions linked to an investment. */
  trading: number;
  /** Every other commission of investing. */
  service: number;
  /** The share of the trading commissions of the total; `null` when the total is not above 0. */
  trading_percent: number | null;
  /** The trades dated in the period. */
  trade_count: number;
  /** The trading commissions per trade; `null` without a trade. */
  average_per_trade: number | null;
  /** A row per institution with a commission, largest total first, then by name. */
  rows: (FeeInstitution & {
    trading: number;
    service: number;
    total: number;
    /** The share of the total among the institutions above zero; `null` for one below zero. */
    percent: number | null;
    /** The trades of the period at the institution. */
    trade_count: number;
    average_per_trade: number | null;
  })[];
  unconverted: UnconvertedSummary;
};

/** How a report groups the positions. */
export type HoldingGroup = 'asset_class' | 'stock' | 'broker';
const HOLDING_GROUPS: readonly HoldingGroup[] = ['asset_class', 'stock', 'broker'];

/** A group of positions: `asset_class`, the class or `unknown`; `stock`, the stock id; `broker`, the institution id. */
export type GroupKey = { group: HoldingGroup; key: string; name: string };

export type HoldingsOptions = ReportPeriodOptions & { group_by: HoldingGroup };

/** What a group did in a period. */
export type HoldingActivity = {
  /** Of the trades dated in the period. */
  buys: number;
  sells: number;
  dividends: DividendAmounts;
  /** The taxes of investing of the group. */
  taxes: number;
  /** The commissions of investing of the group. */
  commissions: number;
};

/** A part of a row of holdings: a broker of a stock, or a stock of an asset class or of a broker. */
export type HoldingPart = GroupKey & {
  /** `null` for a part that is not one stock. */
  quantity: number | null;
  cost_basis: number;
  market_value: number;
  /** The share of the market value of the row. */
  percent: number | null;
  return_percent: number | null;
};

/** The open positions of a group on the last day of a period. */
export type HoldingRow = GroupKey &
  PortfolioPoint &
  HoldingActivity & {
    /** For a stock only. */
    quantity: number | null;
    /** The share of the market value of every broker as one pool. */
    weight: number | null;
    /** For a stock only. */
    asset_class: AssetClass | null;
    /** For a stock only. */
    price_currency: string | null;
    /** For a stock only. */
    close: number | null;
    /** For a stock only. */
    price_date: string | null;
    /** Largest market value first, then by name. */
    parts: HoldingPart[];
  };

export type HoldingsReport = PortfolioWarnings & {
  period: DateRange;
  group_by: HoldingGroup;
  /** Largest market value first, then by name. */
  rows: HoldingRow[];
  /** Of every broker as one pool, with what every group did, the service commissions included. */
  totals: PortfolioPoint & HoldingActivity;
};

/** What the portfolio did in one month of a timeline. */
export type InvestmentMonthlyPoint = {
  /** 1..12 */
  month: number;
  buys: number;
  sells: number;
  /** Of the last day of the month, or of the period when it ends inside the month. */
  cost_basis: number;
  market_value: number;
  /** Unrealized gain (`market_value - cost_basis`) on that day. */
  unrealized: number;
  /** The gross. */
  dividends: number;
  /** The taxes linked to dividends. */
  dividend_taxes: number;
  /** The gross less the taxes and the commissions linked to dividends. */
  net_dividends: number;
  /** Whether the period ends inside the month before its last day. */
  partial: boolean;
  /** Whether the month starts after the period. */
  future: boolean;
};

export type InvestmentTimelineReport = ReportPeriodMeta & {
  /** The buys of the whole months per month. */
  buys_average: number;
  /** The gross dividends of the whole months per month. */
  dividends_average: number;
  /** Always 12 months, January first. */
  points: InvestmentMonthlyPoint[];
};

export type PortfolioCurrencyMixReport = {
  as_of: string;
  /** Largest first, then by currency, the stocks without a trading currency last among equals. */
  rows: {
    /** `null` for the stocks without a trading currency. */
    currency: string | null;
    market_value: number;
    /** The share of the market value of every stock. */
    percent: number | null;
    stocks: number;
  }[];
};

export type InvestmentHistoryOptions = YearRange & {
  currency: string;
  /** The period of the current year: its year is valued on its last day. */
  current_period?: DateRange;
};

/** The portfolio at the end of one year and what it did in the year. */
export type InvestmentHistoryPoint = PortfolioPoint & {
  year: number;
  /** The change of the market value against the end of the year before; `null` when that is not above 0. */
  value_change_percent: number | null;
  /** Of the trades dated in the year. */
  buys: number;
  sells: number;
  /** The gross dividends. */
  dividends: number;
  /** The taxes of investing. */
  taxes: number;
  /** The commissions of investing. */
  commissions: number;
  /** Whether `current_period` is in this year and ends before December 31. */
  partial: boolean;
};

export type InvestmentTrendKey = 'market_value' | 'cost_basis' | 'dividends' | 'commissions';
const TREND_KEYS: readonly InvestmentTrendKey[] = ['market_value', 'cost_basis', 'dividends', 'commissions'];

export type InvestmentTrendRow = {
  key: InvestmentTrendKey;
  /** From the first whole year above 0 to the latest whole year; `null` without two such years. */
  growth_percent: number | null;
  /** One point per year of the range, oldest first: the value at the end of the year, or the flow of the year. */
  points: { year: number; amount: number; partial: boolean }[];
};

/** In the order of the keys above. */
export type InvestmentTrends = { rows: InvestmentTrendRow[] };

export type AllTimeOptions = { as_of: string; currency: string; group_by: HoldingGroup };

/** What positions did up to a day. */
export type AllTimeAmounts = {
  /** Every buy. */
  invested: number;
  /** Of the open positions. */
  cost_basis: number;
  unrealized: number;
  realized: number;
  /** The gross dividends. */
  dividends: number;
  /** The taxes of investing. */
  taxes: number;
  /** The commissions of investing. */
  commissions: number;
  /** `unrealized + realized + dividends - taxes - commissions`. */
  net_return: number;
  /** The net return against invested; `null` when invested is not above 0. */
  return_percent: number | null;
};

export type AllTimeTotals = AllTimeAmounts & {
  /** `taxes + commissions`. */
  fees: number;
  /** Each component against `invested`; `null` when `invested` is not above 0. */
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
  /** Largest net return first, then by name. */
  rows: (GroupKey &
    AllTimeAmounts & {
      /** Whether every position of the group is sold out. */
      closed: boolean;
    })[];
  /** Of every broker as one pool, with the service commissions no row has. */
  totals: AllTimeTotals;
};

/** The figures of investing of a period that other reports reuse. */
export type InvestmentTotals = {
  buys: number;
  sells: number;
  /** `buys - sells`. */
  net_invested: number;
  /** The commissions of investing. */
  commissions: number;
  /** The taxes of investing. */
  taxes: number;
  /** The trades and the fees without a rate, counted as 0. */
  unconverted: UnconvertedSummary;
  /** The trades without a rate, the fees of investing left out. */
  unconverted_trades: UnconvertedSummary;
};

/** One trade of a period. */
type TradeRecord = {
  id: number;
  date: string;
  stock_id: number;
  broker_id: number;
  operation: 'buy' | 'sell';
  amount: number;
};

/**
 * The trades, the dividends, and the fees of investing of a period; `unconverted` names the dividends and the fees
 * without a rate, as the warnings of the portfolio name the trades.
 */
type Activity = {
  trades: TradeRecord[];
  dividends: DividendRecord[];
  fees: FeeRecord[];
  unconverted: UnconvertedSummary;
};

/** One dividend of a period with its whole amount. */
type DividendRecord = {
  id: number;
  date: string;
  stock_id: number;
  broker_id: number;
  gross: number;
  converted: boolean;
};

/** A fee of investing with whose it is: the stock and the institution. */
type FeeRecord = InvestmentFee & {
  /** The stock of the record it is linked to; none for a fee linked to neither an investment nor a dividend. */
  stock_id: number | null;
  /** The broker of the record it is linked to, or who took a commission linked to neither. */
  owner: FeeInstitution;
};

/** The stock and the broker of a trade or of a dividend. */
type Holder = { stock_id: number; broker_id: number };

/** A day before every record: the start of a period of everything up to a day. */
const EARLIEST = '0000-01-01';

/** How many ids one read takes at most: a list of ids is one SQL variable each, and SQLite limits them. */
const IDS_PER_READ = 500;

/** Reports over the investments, the dividends, and the fees of investing in one default currency. Reads only. */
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

  /**
   * The portfolio and what it did in a period.
   * @param options - default currency and the inclusive date range.
   */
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

  /**
   * The open positions on the last day of a period by a group.
   * @param options - default currency, the inclusive date range, and the group.
   */
  holdings(options: HoldingsOptions): Result<HoldingsReport> {
    const issues = [...this.periodIssues(options), ...groupIssues(options.group_by)];
    if (issues.length > 0) return { ok: false, issues };
    const { currency } = options;
    const period = { from: options.from, to: options.to };
    const snapshot = this.portfolio.snapshot(period.to, currency);
    const pool = snapshot.market_value;
    const activity = this.activity(period, currency);
    const classOf = new Map(this.stocks.choices().map((stock) => [stock.id, stock.asset_class ?? UNKNOWN_CLASS]));
    /** Every broker on its own with its open positions: read only by the groups of stocks and of brokers. */
    const brokersOf = () => {
      const names = this.institutionNames();
      return [...this.portfolio.byBroker(period.to, currency)].map(([brokerId, scope]) => ({
        key: { group: 'broker' as const, key: String(brokerId), name: names.get(brokerId) ?? '' },
        point: pointOf(scope),
        positions: scope.positions.filter((position) => position.status === 'open'),
      }));
    };
    /** A row of a group: its point, what it did, its weight, and its parts. */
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

  /**
   * What the portfolio did in a period month by month, over the 12 months of the year it starts in.
   * @param options - default currency and the inclusive date range.
   */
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

  /**
   * The market value of the last day of a period per trading currency of the stocks.
   * @param options - default currency and the inclusive date range.
   */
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

  /**
   * The commissions of investing of a period: trading and service.
   * @param options - default currency and the inclusive date range.
   */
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

  /**
   * The dividends of a period and what was taken of them.
   * @param options - default currency and the inclusive date range.
   */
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

  /**
   * The portfolio at the end of every year of a range and what it did in each.
   * @param options - default currency, the inclusive range of years, and optionally the period of the current year.
   * @returns one point per year, oldest first.
   */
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
    // The trades are summed by the database; only the dividends and the fees are read.
    const activity = this.activity(range, options.currency, false);
    // The year of the current period ends on its last day, as its valuation does.
    const partial = years.find((year) => lastDay(year) < `${year}-12-31`);
    const traded = this.investmentsView.sum({
      filter: { currency: options.currency },
      ranges: [{ column: 'date', gte: range.from, lte: range.to }],
      ...(partial === undefined
        ? {}
        : {
            anyOf: [
              [
                { ranges: [{ column: 'date' as const, lte: lastDay(partial) }] },
                { ranges: [{ column: 'date' as const, gte: `${partial + 1}-01-01` }] },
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

  /**
   * The years of `history` per line, with the growth across whole years.
   * @param options - default currency, the inclusive range of years, and optionally the period of the current year.
   */
  trends(options: InvestmentHistoryOptions): Result<InvestmentTrends> {
    const history = this.history(options);
    if (!history.ok) return history;
    const rows = TREND_KEYS.map((key) => {
      const points = history.data.map((point) => ({
        year: point.year,
        amount: point[key],
        partial: point.partial,
      }));
      return { key, growth_percent: seriesGrowth(points.filter((point) => !point.partial)), points };
    });
    return { ok: true, data: { rows } };
  }

  /**
   * Every position ever held up to a day by a group, open and closed, with what it returned.
   * @param options - the day, default currency, and the group.
   */
  allTime(options: AllTimeOptions): Result<InvestmentAllTimeReport> {
    const issues = [
      ...currencyIssues(options.currency, this.currencies.defaultCodes()),
      ...dateIssues('as_of', options.as_of),
      ...groupIssues(options.group_by),
    ];
    if (issues.length > 0) return { ok: false, issues };
    const { as_of, currency } = options;
    const pool = this.portfolio.allTime(as_of, currency);
    // The positions come from the portfolio: only the dividends and the fees are read.
    const activity = this.activity({ from: EARLIEST, to: as_of }, currency, false);
    /** A row of a group: what its positions and its records did. */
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

  /**
   * The figures of investing of a period that other reports reuse: the one place they are worked out.
   * Checks nothing and answers plain values, so it is not listed for IPC.
   * @param period - the inclusive date range, checked by the caller.
   * @param currency - a default currency the caller has checked.
   */
  totals(period: DateRange, currency: string): InvestmentTotals {
    const groups = this.investmentsView.sum({
      filter: { currency },
      ranges: [{ column: 'date', gte: period.from, lte: period.to }],
      column: 'amount',
      groupBy: ['operation', 'original_currency'],
    });
    return investmentTotals(groups, this.fees.investmentFees({ from: period.from, to: period.to }, currency).items);
  }

  /**
   * The figures of `totals` of a period split by month or by year, in one read of the trades and one of the fees.
   * Checks nothing and answers plain values, so it is not listed for IPC.
   * @param period - the inclusive date range, checked by the caller.
   * @param currency - a default currency the caller has checked.
   * @param by - by month or by year.
   * @returns by `YYYY-MM` or `YYYY`, only the months or the years with a trade or a fee of investing; they add up to
   * `totals`.
   */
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

  /**
   * The trades, the dividends, and the fees of investing of a period.
   * @param period - the days.
   * @param currency - a default currency the caller has checked.
   * @param withTrades - whether the trades are read; none are when left false.
   */
  private activity(period: DateRange, currency: string, withTrades = true): Activity {
    const trades = withTrades
      ? this.investmentsView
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
          }))
      : [];
    const dividends = this.dividendRecords(period, currency);
    const fees = this.feeRecords(period, currency, { trades, dividends: dividends.items });
    return {
      trades,
      dividends: dividends.items,
      fees: fees,
      unconverted: mergeUnconverted([dividends.unconverted, feesUnconverted(fees, dividends.items)]),
    };
  }

  /**
   * The fees of investing of a period, each with the stock and the broker of the record it is linked to, or with who
   * took a commission linked to neither: its institution, then that of its account, then External, then Unknown.
   * @param period - the days of the fees.
   * @param currency - a default currency the caller has checked.
   * @param known - trades and dividends already read: only the records of other fees are read.
   */
  private feeRecords(
    period: DateRange,
    currency: string,
    known: { trades?: TradeRecord[]; dividends?: DividendRecord[] } = {},
  ): FeeRecord[] {
    const fees = this.fees.investmentFees(period, currency);
    /** The holders of the records the fees are linked to, those not known read once. */
    const holders = (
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
    const trades = holders('investment_id', known.trades ?? [], this.investmentsView);
    const dividends = holders('dividend_id', known.dividends ?? [], this.dividendsView);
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

  /**
   * The dividends of a period as whole amounts: the converted amount plus the External charges linked to each.
   * @param period - the days of the dividends.
   * @param currency - a default currency the caller has checked.
   * @returns the dividends by date, and those and their charges without a rate.
   */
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

  /**
   * How many trades of a period each broker has, with a rate or not.
   * @param period - the days of the trades.
   * @param currency - a default currency the caller has checked.
   */
  private tradeCounts(period: DateRange, currency: string): Map<number, number> {
    const groups = this.investmentsView.sum({
      filter: { currency },
      ranges: [{ column: 'date', gte: period.from, lte: period.to }],
      column: 'amount',
      groupBy: ['broker_id'],
    });
    return new Map(groups.map((group) => [group.broker_id, group.count]));
  }

  /** The name of every institution by id. */
  private institutionNames(): Map<number, string> {
    return new Map(this.institutions.choices().map((institution) => [institution.id, institution.name]));
  }

  /** The ticker of every stock by id. */
  private tickers(): Map<number, string> {
    return new Map(this.stocks.choices().map((stock) => [stock.id, stock.ticker]));
  }

  /** Checks the options of a report of one period. */
  private periodIssues(options: ReportPeriodOptions): Issue[] {
    return periodReportIssues(options, this.currencies.defaultCodes());
  }
}

/** The totals of a portfolio with the unrealized gain against the cost. */
function pointOf(totals: PortfolioTotals): PortfolioPoint {
  return {
    cost_basis: totals.cost_basis,
    market_value: totals.market_value,
    unrealized: totals.unrealized,
    return_percent: totals.cost_basis > 0 ? percentage(totals.unrealized.gain, totals.cost_basis) : null,
  };
}

/** The records without a rate, by the currency of each. */
function unconvertedOf(currencies: string[]): UnconvertedSummary {
  return { count: currencies.length, currencies: [...new Set(currencies)].sort((a, b) => a.localeCompare(b)) };
}

/**
 * The stock and the broker of trades or of dividends.
 * @param view - the investments or the dividends.
 * @param ids - the ids of the records.
 * @param currency - a default currency: the views hold one row per record and default currency.
 * @returns by id; an id of no record is left out.
 */
function holdersOf(
  view: ReadRepository<InvestmentListRow> | ReadRepository<DividendListRow>,
  ids: number[],
  currency: string,
): Map<number, Holder> {
  const unique = [...new Set(ids)];
  const holders = new Map<number, Holder>();
  for (let i = 0; i < unique.length; i += IDS_PER_READ) {
    const rows = (view as ReadRepository<{ id: number; currency: string } & Holder>).export({
      selection: { filter: { currency }, oneOf: [{ column: 'id', values: unique.slice(i, i + IDS_PER_READ) }] },
      sort: [{ column: 'id', order: 'asc' }],
    });
    for (const row of rows) holders.set(row.id, { stock_id: row.stock_id, broker_id: row.broker_id });
  }
  return holders;
}

/**
 * The dividends and what was taken of them.
 * @param dividends - the dividends of a period.
 * @param fees - the fees of investing of the period: those linked to a dividend are taken of the dividends.
 */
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

/**
 * The dividends of the whole months of a period per month, and the run-rate of the net of a partial year.
 * @param meta - the period with its whole months.
 * @param dividends - the dividends of the period.
 * @param fees - the fees of investing of the period.
 */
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

/** Whether a fee of investing is a trading commission: one linked to an investment. */
function isTrading(fee: InvestmentFee): boolean {
  return fee.kind === 'commission' && fee.investment_id !== null;
}

/** The commissions of investing among fees: trading, service, and both. */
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

/** The trading commissions per trade; `null` without a trade. */
function perTrade(trading: number, trades: number): number | null {
  return trades > 0 ? trading / trades : null;
}

/**
 * The commissions of investing by who took them.
 * @param fees - the fees of investing of a period.
 * @param trades - the trades of the period by broker.
 * @returns a row per institution with a commission, largest total first, then by name.
 */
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

/**
 * The figures of investing that other reports reuse; see `InvestmentReportService.totals`.
 * @param groups - the trades summed by operation and original currency.
 * @param fees - the fees of investing.
 */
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

/** The taxes among fees of investing. */
function taxesOf(fees: InvestmentFee[]): number {
  return fees.reduce((sum, fee) => (fee.kind === 'tax' ? sum + fee.amount : sum), 0);
}

/** The group of one stock. */
function stockKey(position: Pick<PortfolioPosition, 'stock_id' | 'ticker'>): GroupKey {
  return { group: 'stock', key: String(position.stock_id), name: position.ticker };
}

/** Largest market value first, then by name. */
function byValue(a: GroupKey & { market_value: number }, b: GroupKey & { market_value: number }): number {
  return b.market_value - a.market_value || a.name.localeCompare(b.name);
}

/**
 * The parts of a row with their share of its market value.
 * @param value - the market value of the row.
 * @param parts - the parts.
 * @returns largest market value first, then by name.
 */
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

/** What an asset class row is called for the stocks without a class. */
const UNKNOWN_CLASS = 'unknown';

/** Adds gains; a part is `null` when it is `null` in any of them. */
function sumGains(gains: Gain[]): Gain {
  return gains.reduce<Gain>(
    (sum, one) => ({
      gain: sum.gain + one.gain,
      price_gain: sum.price_gain === null || one.price_gain === null ? null : sum.price_gain + one.price_gain,
      fx_gain: sum.fx_gain === null || one.fx_gain === null ? null : sum.fx_gain + one.fx_gain,
    }),
    { gain: 0, price_gain: 0, fx_gain: 0 },
  );
}

/** The cost, the value, and the unrealized gain of several points together. */
function sumPoints(points: PortfolioPoint[]): PortfolioPoint {
  return pointOf({
    cost_basis: points.reduce((sum, point) => sum + point.cost_basis, 0),
    market_value: points.reduce((sum, point) => sum + point.market_value, 0),
    unrealized: sumGains(points.map((point) => point.unrealized)),
  });
}

/** What only the row of a stock has. */
function notAStock(): Pick<HoldingRow, 'quantity' | 'asset_class' | 'price_currency' | 'close' | 'price_date'> {
  return { quantity: null, asset_class: null, price_currency: null, close: null, price_date: null };
}

/** A part of a row before its share is known. */
type PartInput = GroupKey & PortfolioPoint & { quantity: number | null };

/** Who a record of a period is of: the stock and the broker of a trade or a dividend, the stock and owner of a fee. */
type Whose = { stock_id: number | null; broker_id: number | null };

/**
 * What a group did in a period.
 * @param activity - the trades, the dividends, and the fees of the period.
 * @param inGroup - whether a record is of the group.
 */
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

/** The records of an activity dated in a range. */
function inRange(activity: Activity, range: DateRange): Activity {
  const within = (record: { date: string }) => record.date >= range.from && record.date <= range.to;
  return {
    trades: activity.trades.filter(within),
    dividends: activity.dividends.filter(within),
    fees: activity.fees.filter(within),
    unconverted: activity.unconverted,
  };
}

/** The totals of a portfolio that holds nothing. */
function emptyTotals(): PortfolioTotals {
  return { cost_basis: 0, market_value: 0, unrealized: { gain: 0, price_gain: 0, fx_gain: 0 } };
}

/**
 * What positions did up to a day, with what their group did.
 * @param positions - every position of the group, open and closed.
 * @param done - the dividends, the taxes, and the commissions of the group up to the day.
 */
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

/** Totals of the all-time report, including `fees` and each component's percentage of invested. */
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

/** Checks the group of a report: one of the three. */
function groupIssues(group: HoldingGroup): Issue[] {
  if (HOLDING_GROUPS.includes(group)) return [];
  return [{ field: 'group_by', message: errorFormat('group_by', group, 'asset_class, stock, or broker') }];
}

/**
 * The fees of investing without a rate, each named once: an External charge of one of the dividends is left out, as
 * the dividends already name it with their charges.
 * @param fees - the fees of investing.
 * @param dividends - the dividends whose charges are named with them.
 * @param keep - the fees to name; every one by default.
 */
function feesUnconverted(
  fees: InvestmentFee[],
  dividends: DividendRecord[],
  keep: (fee: InvestmentFee) => boolean = () => true,
): UnconvertedSummary {
  const charged = new Set(dividends.map((dividend) => dividend.id));
  const namedWithDividend = (fee: InvestmentFee) =>
    fee.dividend_id !== null && charged.has(fee.dividend_id) && fee.external && fee.original_amount > 0;
  return unconvertedOf(
    fees.filter((fee) => keep(fee) && !fee.converted && !namedWithDividend(fee)).map((fee) => fee.original_currency),
  );
}
