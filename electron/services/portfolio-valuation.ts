import type { AssetClass, ReadRepository } from '@db';
import { addDays, monthEnd } from './core';
import type { DateRange, RateLookup, UnconvertedSummary } from './core';
import type { InvestmentListRow } from './investments';
import type { RateService } from './rates';
import { FIRST_CLOSE_REACH_DAYS } from './stock-prices';
import type { StockPriceDto } from './stock-prices';
import type { StockDto, StockService } from './stocks';

/** The investments a portfolio holds: of one broker, or of every broker when left out. */
export type PortfolioScope = { broker_id?: number };

/** The part of a gain made by the price of the stock and the part made by the rate; `null` when not known. */
export type GainParts = { price_gain: number | null; fx_gain: number | null };

/** A gain with its parts. */
export type Gain = GainParts & { gain: number };

/** One stock of a portfolio on a day. */
export type PortfolioPosition = {
  stock_id: number;
  ticker: string;
  asset_class: AssetClass | null;
  status: 'open' | 'closed';
  quantity: number;
  cost_basis: number;
  /** 0 for a closed position. */
  average_cost: number;
  close: number | null;
  /** The day of the close used. */
  price_date: string | null;
  price_currency: string | null;
  market_value: number;
  unrealized: Gain;
  /** Every buy up to the day. */
  invested: number;
  /** Every sale up to the day. */
  proceeds: number;
  realized: Gain;
};

/** What a portfolio could not work out: each is counted as 0. */
export type PortfolioWarnings = {
  unconverted: UnconvertedSummary;
  oversold: { stock_id: number; ticker: string; date: string; quantity: number }[];
  missing_prices: {
    stock_id: number;
    ticker: string;
    reason: 'unverified' | 'missing_price' | 'missing_currency' | 'missing_rate';
  }[];
};

/** The cost, the value, and the unrealized gain of the open positions. */
export type PortfolioTotals = { cost_basis: number; market_value: number; unrealized: Gain };

/** The open positions on a day. */
export type PortfolioSnapshot = PortfolioTotals & PortfolioWarnings & { as_of: string; positions: PortfolioPosition[] };

/** What a portfolio did in a period. */
export type PortfolioPeriodSummary = PortfolioWarnings & {
  period: DateRange;
  /** On the day before `period.from`. */
  start: PortfolioTotals;
  /** On `period.to`. */
  end: PortfolioTotals;
  buys: number;
  sells: number;
  /** `buys - sells`. */
  net_added: number;
  /** Of the sales in the period. */
  realized: Gain;
  trade_count: number;
  by_broker: { broker_id: number; buys: number; sells: number; trade_count: number }[];
  /** The end of each month, the last one `period.to`. */
  months: { date: string; cost_basis: number; market_value: number }[];
  /** The stocks and the brokers with an open position on `period.to`, each broker on its own. */
  held: { stocks: number; brokers: number };
};

/** Every position ever held, up to a day. */
export type PortfolioAllTime = PortfolioTotals &
  PortfolioWarnings & {
    as_of: string;
    /** Open and closed, by ticker. */
    positions: PortfolioPosition[];
    invested: number;
    proceeds: number;
    realized: Gain;
  };

/** A quantity this close to 0 is nothing: what is left of decimals after a position is sold out. */
const EPSILON = 1e-9;

/** The average cost of one stock, as the ledger is replayed. */
type Holding = {
  stock_id: number;
  quantity: number;
  cost: number;
  /** The cost in the currency of the trades. */
  cost_original: number;
  /** The currency of the trades of the position since it was last opened. */
  currency: string | null;
  /** Whether a trade of the position is in another currency or has no converted amount. */
  mixed: boolean;
  invested: number;
  proceeds: number;
  realized: Gain;
};

/** A sale replayed: its day and its gain. */
type Sale = { date: string; gain: Gain };

/** The holdings and the warnings of trades on a day. */
type State = {
  holdings: Map<number, Holding>;
  unconverted: UnconvertedSummary;
  oversold: PortfolioWarnings['oversold'];
};

/** Adds gains; a part is `null` when it is `null` in any of them. */
function addGains(gains: Gain[]): Gain {
  return gains.reduce<Gain>(
    (sum, one) => ({
      gain: sum.gain + one.gain,
      price_gain: sum.price_gain === null || one.price_gain === null ? null : sum.price_gain + one.price_gain,
      fx_gain: sum.fx_gain === null || one.fx_gain === null ? null : sum.fx_gain + one.fx_gain,
    }),
    { gain: 0, price_gain: 0, fx_gain: 0 },
  );
}

/**
 * The value and the gains of the stocks the investments hold, by average cost within a broker scope, shared by the
 * reports. Reads only; the caller checks the report currency.
 */
export class PortfolioValuationService {
  constructor(
    private readonly investments: ReadRepository<InvestmentListRow>,
    private readonly prices: ReadRepository<StockPriceDto>,
    private readonly stocks: StockService,
    private readonly rates: RateService,
  ) {}

  /**
   * The open positions on a day, valued at the latest close on or before it.
   * @param asOf - the day.
   * @param currency - a default currency the caller has checked.
   * @param scope - one broker; every broker when left out.
   */
  snapshot(asOf: string, currency: string, scope: PortfolioScope = {}): PortfolioSnapshot {
    return this.snapshotOf(this.run(currency, scope), asOf);
  }

  /**
   * What `snapshot` of every broker together and `byBroker` give for a day, in one read of the investments, the
   * stocks, the rates, and the closes.
   * @param asOf - the day.
   * @param currency - a default currency the caller has checked.
   */
  snapshotWithBrokers(
    asOf: string,
    currency: string,
  ): { snapshot: PortfolioSnapshot; brokers: Map<number, PortfolioAllTime> } {
    const run = this.run(currency, {});
    const trades = run.trades(asOf);
    return { snapshot: this.snapshotOf(run, asOf, trades), brokers: this.brokersOf(run, asOf, trades) };
  }

  /** The open positions on a day of one run; its trades are read when not given. */
  private snapshotOf(run: Run, asOf: string, trades?: Trade[]): PortfolioSnapshot {
    const [state] = run.replay(asOf, [asOf], trades).states;
    const valued = run.value(state, asOf);
    return {
      as_of: asOf,
      ...valued.totals,
      positions: valued.positions.filter((position) => position.status === 'open'),
      ...this.warnings(state, valued.missing),
    };
  }

  /**
   * What a portfolio did in a period: its totals on the day before and on the last day, its trades, the realized gain
   * of its sales, and its cost and value at the end of each month.
   * @param period - the days.
   * @param currency - a default currency the caller has checked.
   * @param scope - one broker; every broker when left out.
   * @returns the summary, with the warnings of its last day.
   */
  periodSummary(period: DateRange, currency: string, scope: PortfolioScope = {}): PortfolioPeriodSummary {
    const run = this.run(currency, scope);
    const before = addDays(period.from, -1);
    const ends = monthEnds(period);
    const { states, sales, trades } = run.replay(period.to, [before, ...ends]);
    const [startState, ...monthStates] = states;
    const endState = monthStates[monthStates.length - 1];
    // The last month ends on `period.to`: its valuation is the one of the end.
    const valued = ends.map((date, index) => run.value(monthStates[index], date));
    const end = valued[valued.length - 1];
    const months = ends.map((date, index) => ({
      date,
      cost_basis: valued[index].totals.cost_basis,
      market_value: valued[index].totals.market_value,
    }));
    const inPeriod = trades.filter((trade) => trade.date >= period.from);
    const brokers = new Map<number, { broker_id: number; buys: number; sells: number; trade_count: number }>();
    for (const trade of inPeriod) {
      const broker = brokers.get(trade.broker_id) ?? { broker_id: trade.broker_id, buys: 0, sells: 0, trade_count: 0 };
      broker[trade.operation === 'buy' ? 'buys' : 'sells'] += trade.amount ?? 0;
      broker.trade_count += 1;
      brokers.set(trade.broker_id, broker);
    }
    const by_broker = [...brokers.values()].sort((a, b) => a.broker_id - b.broker_id);
    const buys = by_broker.reduce((sum, broker) => sum + broker.buys, 0);
    const sells = by_broker.reduce((sum, broker) => sum + broker.sells, 0);
    return {
      period: { from: period.from, to: period.to },
      start: run.value(startState, before).totals,
      end: end.totals,
      buys,
      sells,
      net_added: buys - sells,
      realized: addGains(sales.filter((sale) => sale.date >= period.from).map((sale) => sale.gain)),
      trade_count: inPeriod.length,
      by_broker,
      months,
      held: heldOf(trades),
      ...this.warnings(endState, end.missing),
    };
  }

  /**
   * Every position ever held up to a day, open and closed, with what was invested, received, and gained.
   * @param asOf - the day.
   * @param currency - a default currency the caller has checked.
   * @param scope - one broker; every broker when left out.
   */
  allTime(asOf: string, currency: string, scope: PortfolioScope = {}): PortfolioAllTime {
    return this.allTimeOf(this.run(currency, scope), asOf);
  }

  /**
   * Every position ever held up to a day of every broker with investments, each broker as a scope of its own, in one
   * read of the investments.
   * @param asOf - the day.
   * @param currency - a default currency the caller has checked.
   * @returns what `allTime` gives for each broker, by its id.
   */
  byBroker(asOf: string, currency: string): Map<number, PortfolioAllTime> {
    const run = this.run(currency, {});
    return this.brokersOf(run, asOf, run.trades(asOf));
  }

  /**
   * Every position ever held up to a day of every broker of one run, each broker as a scope of its own.
   * @param trades - the trades of every broker up to the day, in the order of the replay.
   */
  private brokersOf(run: Run, asOf: string, trades: Trade[]): Map<number, PortfolioAllTime> {
    const byBroker = new Map<number, Trade[]>();
    for (const trade of trades) {
      const list = byBroker.get(trade.broker_id) ?? [];
      list.push(trade);
      byBroker.set(trade.broker_id, list);
    }
    return new Map(
      [...byBroker].map(([brokerId, list]) => [
        brokerId,
        this.allTimeOf(run.scoped({ broker_id: brokerId }), asOf, list),
      ]),
    );
  }

  /** Every position ever held up to a day of one run; its trades are read when not given. */
  private allTimeOf(run: Run, asOf: string, trades?: Trade[]): PortfolioAllTime {
    const [state] = run.replay(asOf, [asOf], trades).states;
    const valued = run.value(state, asOf);
    const sum = (key: 'invested' | 'proceeds') => valued.positions.reduce((total, p) => total + p[key], 0);
    return {
      as_of: asOf,
      ...valued.totals,
      positions: valued.positions,
      invested: sum('invested'),
      proceeds: sum('proceeds'),
      realized: addGains(valued.positions.map((position) => position.realized)),
      ...this.warnings(state, valued.missing),
    };
  }

  /**
   * The cost, the value, and the unrealized gain of the open positions on several days, in one replay of the trades.
   * @param days - the days, in any order.
   * @param currency - a default currency the caller has checked.
   * @param scope - one broker; every broker when left out.
   * @returns the totals of each day, oldest first.
   */
  totalsOn(days: string[], currency: string, scope: PortfolioScope = {}): (PortfolioTotals & { date: string })[] {
    if (days.length === 0) return [];
    const sorted = [...new Set(days)].sort((a, b) => a.localeCompare(b));
    const run = this.run(currency, scope);
    const { states } = run.replay(sorted[sorted.length - 1], sorted);
    return sorted.map((date, index) => ({ date, ...run.value(states[index], date).totals }));
  }

  /** The warnings of a day: of its trades, and of its valuation. */
  private warnings(state: State, missing: PortfolioWarnings['missing_prices']): PortfolioWarnings {
    return { unconverted: state.unconverted, oversold: state.oversold, missing_prices: missing };
  }

  /** One calculation: the stocks, the rates, and the closes are read once for it. */
  private run(currency: string, scope: PortfolioScope): Run {
    return new Run(
      this.investments,
      this.prices,
      new Map(this.stocks.choices().map((stock) => [stock.id, stock])),
      this.rates.storedRates(true),
      currency,
      scope,
    );
  }
}

/**
 * The last day of each month of a period, the last one the last day of the period.
 * @param period - non-empty range.
 */
function monthEnds(period: DateRange): string[] {
  const ends: string[] = [];
  for (let end = monthEnd(period.from); end < period.to; end = monthEnd(addDays(end, 1))) ends.push(end);
  ends.push(period.to);
  return ends;
}

/**
 * The stocks and the brokers with an open position after trades, each broker on its own: a sale takes no more than
 * the broker holds of the stock, as in the replay of one broker.
 * @param trades - the trades of every broker, in the order of the replay.
 */
function heldOf(trades: Trade[]): { stocks: number; brokers: number } {
  const quantities = new Map<string, { broker_id: number; stock_id: number; quantity: number }>();
  for (const trade of trades) {
    const key = `${trade.broker_id}:${trade.stock_id}`;
    const position = quantities.get(key) ?? { broker_id: trade.broker_id, stock_id: trade.stock_id, quantity: 0 };
    if (trade.operation === 'buy') position.quantity += trade.quantity;
    else {
      const held = position.quantity > EPSILON ? position.quantity : 0;
      position.quantity = held - Math.min(trade.quantity, held);
    }
    if (position.quantity <= EPSILON) position.quantity = 0;
    quantities.set(key, position);
  }
  const open = [...quantities.values()].filter((position) => position.quantity > EPSILON);
  return {
    stocks: new Set(open.map((position) => position.stock_id)).size,
    brokers: new Set(open.map((position) => position.broker_id)).size,
  };
}

/** A trade as the ledger reads it. */
type Trade = Pick<
  InvestmentListRow,
  | 'id'
  | 'date'
  | 'broker_id'
  | 'stock_id'
  | 'operation'
  | 'quantity'
  | 'original_amount'
  | 'original_currency'
  | 'amount'
>;

/** One calculation of a portfolio in one currency and scope. */
class Run {
  constructor(
    private readonly investments: ReadRepository<InvestmentListRow>,
    private readonly prices: ReadRepository<StockPriceDto>,
    private readonly stocks: Map<number, StockDto>,
    private readonly rates: RateLookup,
    private readonly currency: string,
    private readonly scope: PortfolioScope,
    /** The closes read, by stock and day. */
    private readonly closes = new Map<string, { date: string; close: number } | null>(),
  ) {}

  /** The same calculation in another scope: the stocks, the rates, and the closes read are shared. */
  scoped(scope: PortfolioScope): Run {
    return new Run(this.investments, this.prices, this.stocks, this.rates, this.currency, scope, this.closes);
  }

  /**
   * The trades of the scope up to a day, by date, buys before sales on one day, then by id.
   * @param asOf - the last day.
   */
  trades(asOf: string): Trade[] {
    return this.investments.export({
      selection: {
        filter: {
          currency: this.currency,
          ...(this.scope.broker_id !== undefined ? { broker_id: this.scope.broker_id } : {}),
        },
        ranges: [{ column: 'date', lte: asOf }],
      },
      sort: [
        { column: 'date', order: 'asc' },
        { column: 'operation', order: 'asc' },
        { column: 'id', order: 'asc' },
      ],
    });
  }

  /**
   * Replays the trades of the scope up to a day once.
   * @param asOf - the last day.
   * @param days - the days to keep the holdings of, ascending.
   * @param trades - the trades of the scope up to the day, in the order of `trades`; read when not given.
   * @returns the holdings and the warnings after each of the days, every sale with its gain, and every trade.
   */
  replay(
    asOf: string,
    days: string[],
    trades = this.trades(asOf),
  ): { states: State[]; sales: Sale[]; trades: Trade[] } {
    const holdings = new Map<number, Holding>();
    const missing = new Set<string>();
    let unconvertedCount = 0;
    const oversold: State['oversold'] = [];
    const sales: Sale[] = [];
    const states: State[] = [];
    const keep = () =>
      states.push({
        holdings: new Map(
          [...holdings].map(([id, holding]) => [id, { ...holding, realized: { ...holding.realized } }]),
        ),
        unconverted: { count: unconvertedCount, currencies: [...missing].sort((a, b) => a.localeCompare(b)) },
        oversold: [...oversold],
      });
    let next = 0;
    for (const trade of trades) {
      while (next < days.length && trade.date > days[next]) {
        keep();
        next += 1;
      }
      if (trade.amount === null) {
        unconvertedCount += 1;
        missing.add(trade.original_currency);
      }
      const holding = holdings.get(trade.stock_id) ?? emptyHolding(trade.stock_id);
      holdings.set(trade.stock_id, holding);
      if (trade.operation === 'buy') this.buy(holding, trade);
      else {
        const sale = this.sell(holding, trade);
        if (sale.oversold > 0)
          oversold.push({
            stock_id: trade.stock_id,
            ticker: this.ticker(trade.stock_id),
            date: trade.date,
            quantity: sale.oversold,
          });
        sales.push({ date: trade.date, gain: sale.gain });
      }
    }
    while (next < days.length) {
      keep();
      next += 1;
    }
    return { states, sales, trades };
  }

  /** A buy adds its quantity and its converted proceeds to the position. */
  private buy(holding: Holding, trade: Trade): void {
    if (holding.quantity <= EPSILON) holding.currency = trade.original_currency;
    else if (holding.currency !== trade.original_currency) holding.mixed = true;
    if (trade.amount === null) holding.mixed = true;
    holding.quantity += trade.quantity;
    holding.cost += trade.amount ?? 0;
    holding.cost_original += trade.original_amount;
    holding.invested += trade.amount ?? 0;
  }

  /**
   * A sale takes its share of the cost out of the position as its basis; what it sells beyond the position is
   * oversold, and its part of the proceeds is in no gain.
   * @returns the gain of the sale and the quantity oversold.
   */
  private sell(holding: Holding, trade: Trade): { gain: Gain; oversold: number } {
    const held = holding.quantity > EPSILON ? holding.quantity : 0;
    const sold = Math.min(trade.quantity, held);
    const oversold = trade.quantity - sold > EPSILON ? trade.quantity - sold : 0;
    holding.proceeds += trade.amount ?? 0;
    if (sold === 0) return { gain: { gain: 0, price_gain: 0, fx_gain: 0 }, oversold };
    const share = sold / held;
    const basis = holding.cost * share;
    const basisOriginal = holding.cost_original * share;
    const received = trade.amount ?? 0;
    const gain = (received * sold) / trade.quantity - basis;
    const rate =
      holding.mixed || trade.amount === null || holding.currency !== trade.original_currency
        ? null
        : this.rates.rate(trade.original_currency, this.currency, trade.date);
    const price_gain = rate ? ((trade.original_amount * sold) / trade.quantity - basisOriginal) * rate.rate : null;
    const result: Gain = { gain, price_gain, fx_gain: price_gain === null ? null : gain - price_gain };
    holding.realized = addGains([holding.realized, result]);
    holding.quantity -= sold;
    holding.cost -= basis;
    holding.cost_original -= basisOriginal;
    if (holding.quantity <= EPSILON) Object.assign(holding, closedHolding());
    return { gain: result, oversold };
  }

  /**
   * Values the holdings on a day.
   * @param state - the holdings after the trades of the day.
   * @param day - the day.
   * @returns the positions by ticker, the totals of the open ones, and the positions that could not be valued.
   */
  value(
    state: State,
    day: string,
  ): { positions: PortfolioPosition[]; totals: PortfolioTotals; missing: PortfolioWarnings['missing_prices'] } {
    const missing: PortfolioWarnings['missing_prices'] = [];
    const positions = [...state.holdings.values()]
      .map((holding) => this.position(holding, day, missing))
      .sort((a, b) => a.ticker.localeCompare(b.ticker));
    missing.sort((a, b) => a.ticker.localeCompare(b.ticker));
    const open = positions.filter((position) => position.status === 'open');
    return {
      positions,
      totals: {
        cost_basis: open.reduce((sum, position) => sum + position.cost_basis, 0),
        market_value: open.reduce((sum, position) => sum + position.market_value, 0),
        unrealized: addGains(open.map((position) => position.unrealized)),
      },
      missing,
    };
  }

  /**
   * One position on a day.
   * @param holding - the holding.
   * @param day - the day.
   * @param missing - takes the position with the reason it could not be valued.
   */
  private position(holding: Holding, day: string, missing: PortfolioWarnings['missing_prices']): PortfolioPosition {
    const stock = this.stocks.get(holding.stock_id);
    const open = holding.quantity > EPSILON;
    const base = {
      stock_id: holding.stock_id,
      ticker: stock?.ticker ?? '',
      asset_class: stock?.asset_class ?? null,
      status: open ? ('open' as const) : ('closed' as const),
      quantity: open ? holding.quantity : 0,
      cost_basis: open ? holding.cost : 0,
      average_cost: open ? holding.cost / holding.quantity : 0,
      price_currency: stock?.currency ?? null,
      invested: holding.invested,
      proceeds: holding.proceeds,
      realized: holding.realized,
    };
    if (!open)
      return {
        ...base,
        close: null,
        price_date: null,
        market_value: 0,
        unrealized: { gain: 0, price_gain: 0, fx_gain: 0 },
      };
    const close = this.closeOn(holding.stock_id, day);
    const unvalued = (reason: PortfolioWarnings['missing_prices'][number]['reason']) => {
      missing.push({ stock_id: holding.stock_id, ticker: base.ticker, reason });
      return {
        ...base,
        close: close?.close ?? null,
        price_date: close?.date ?? null,
        market_value: 0,
        unrealized: { gain: -base.cost_basis, price_gain: null, fx_gain: null },
      };
    };
    if (!close) return unvalued(stock?.status === 'unverified' ? 'unverified' : 'missing_price');
    if (!stock?.currency) return unvalued('missing_currency');
    const rate = this.rates.rate(stock.currency, this.currency, day);
    if (!rate) return unvalued('missing_rate');
    const market_value = holding.quantity * close.close * rate.rate;
    const gain = market_value - holding.cost;
    const price_gain =
      holding.mixed || holding.currency !== stock.currency
        ? null
        : (holding.quantity * close.close - holding.cost_original) * rate.rate;
    return {
      ...base,
      close: close.close,
      price_date: close.date,
      market_value,
      unrealized: { gain, price_gain, fx_gain: price_gain === null ? null : gain - price_gain },
    };
  }

  /**
   * The latest close of a stock on or before a day; without one, its first close after the day when that is at most
   * `FIRST_CLOSE_REACH_DAYS` days later. Read once per stock and day.
   */
  private closeOn(stockId: number, day: string): { date: string; close: number } | null {
    const key = `${stockId}:${day}`;
    if (!this.closes.has(key)) {
      const first = (range: { lte: string } | { gte: string; lte: string }, order: 'asc' | 'desc') =>
        this.prices.list(
          {
            filter: { stock_id: stockId },
            ranges: [{ column: 'date', ...range }],
            sort: [{ column: 'date', order }],
            page: 1,
            size: 1,
          },
          // Only the first row is needed: the rows are not counted.
          1,
        ).items[0];
      const row = first({ lte: day }, 'desc') ?? first({ gte: day, lte: addDays(day, FIRST_CLOSE_REACH_DAYS) }, 'asc');
      this.closes.set(key, row ? { date: row.date, close: row.close } : null);
    }
    return this.closes.get(key) ?? null;
  }

  private ticker(stockId: number): string {
    return this.stocks.get(stockId)?.ticker ?? '';
  }
}

/** A position that holds nothing yet. */
function emptyHolding(stockId: number): Holding {
  return {
    stock_id: stockId,
    ...closedHolding(),
    invested: 0,
    proceeds: 0,
    realized: { gain: 0, price_gain: 0, fx_gain: 0 },
  };
}

/** What a position resets to once it is sold out; what it invested, received, and gained stays. */
function closedHolding(): Pick<Holding, 'quantity' | 'cost' | 'cost_original' | 'currency' | 'mixed'> {
  return { quantity: 0, cost: 0, cost_original: 0, currency: null, mixed: false };
}
