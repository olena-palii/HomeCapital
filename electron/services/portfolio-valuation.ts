import { investmentOperations } from '@db';
import type { AssetClass, ReadRepository } from '@db';
import { addDays, monthEnd } from './core';
import type { DateRange, RateLookup, UnconvertedSummary } from './core';
import type { InvestmentListRow } from './investments';
import type { RateService } from './rates';
import { FIRST_CLOSE_REACH_DAYS } from './stock-prices';
import type { StockPriceDto } from './stock-prices';
import type { StockDto, StockService } from './stocks';

export type PortfolioScope = { broker_id?: number };

export type GainParts = { price_gain: number | null; fx_gain: number | null };

export type Gain = GainParts & { gain: number };

export type PortfolioPosition = {
  stock_id: number;
  ticker: string;
  asset_class: AssetClass | null;
  status: 'open' | 'closed';
  quantity: number;
  cost_basis: number;
  average_cost: number;
  close: number | null;
  price_date: string | null;
  price_currency: string | null;
  market_value: number;
  unrealized: Gain;
  invested: number;
  proceeds: number;
  realized: Gain;
};

export type PortfolioWarnings = {
  unconverted: UnconvertedSummary;
  oversold: { stock_id: number; ticker: string; date: string; quantity: number }[];
  missing_prices: {
    stock_id: number;
    ticker: string;
    reason: 'unverified' | 'missing_price' | 'missing_currency' | 'missing_rate';
  }[];
};

export type PortfolioTotals = { cost_basis: number; market_value: number; unrealized: Gain };

export type PortfolioSnapshot = PortfolioTotals & PortfolioWarnings & { as_of: string; positions: PortfolioPosition[] };

export type PortfolioPeriodSummary = PortfolioWarnings & {
  period: DateRange;
  start: PortfolioTotals;
  end: PortfolioTotals;
  buys: number;
  sells: number;
  net_added: number;
  realized: Gain;
  trade_count: number;
  by_broker: { broker_id: number; buys: number; sells: number; trade_count: number }[];
  months: { date: string; cost_basis: number; market_value: number }[];
  held: { stocks: number; brokers: number };
};

export type PortfolioAllTime = PortfolioTotals &
  PortfolioWarnings & {
    as_of: string;
    positions: PortfolioPosition[];
    invested: number;
    proceeds: number;
    realized: Gain;
  };

const SOLD_OUT_DECIMAL_DUST = 1e-9;

const TOTAL_KNOWN_TO_SKIP_COUNT = 1;

type Holding = {
  stock_id: number;
  quantity: number;
  cost: number;
  cost_in_trade_currency: number;
  trade_currency: string | null;
  price_gain_unknown: boolean;
  invested: number;
  proceeds: number;
  realized: Gain;
};

type Sale = { date: string; gain: Gain };

type State = {
  holdings: Map<number, Holding>;
  unconverted: UnconvertedSummary;
  oversold: PortfolioWarnings['oversold'];
};

export function addGains(gains: Gain[]): Gain {
  return gains.reduce<Gain>(
    (sum, one) => ({
      gain: sum.gain + one.gain,
      price_gain: sum.price_gain === null || one.price_gain === null ? null : sum.price_gain + one.price_gain,
      fx_gain: sum.fx_gain === null || one.fx_gain === null ? null : sum.fx_gain + one.fx_gain,
    }),
    { gain: 0, price_gain: 0, fx_gain: 0 },
  );
}

export class PortfolioValuationService {
  constructor(
    private readonly investments: ReadRepository<InvestmentListRow>,
    private readonly prices: ReadRepository<StockPriceDto>,
    private readonly stocks: StockService,
    private readonly rates: RateService,
  ) {}

  snapshot(asOf: string, currency: string, scope: PortfolioScope = {}): PortfolioSnapshot {
    return this.snapshotOf(this.run(currency, scope), asOf);
  }

  snapshotWithBrokers(
    asOf: string,
    currency: string,
  ): { snapshot: PortfolioSnapshot; brokers: Map<number, PortfolioAllTime> } {
    const run = this.run(currency, {});
    const trades = run.trades(asOf);
    return { snapshot: this.snapshotOf(run, asOf, trades), brokers: this.brokersOf(run, asOf, trades) };
  }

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

  periodSummary(period: DateRange, currency: string, scope: PortfolioScope = {}): PortfolioPeriodSummary {
    const run = this.run(currency, scope);
    const before = addDays(period.from, -1);
    const ends = monthEnds(period);
    const { states, sales, trades } = run.replay(period.to, [before, ...ends]);
    const [startState, ...monthStates] = states;
    const endState = monthStates[monthStates.length - 1];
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

  allTime(asOf: string, currency: string, scope: PortfolioScope = {}): PortfolioAllTime {
    return this.allTimeOf(this.run(currency, scope), asOf);
  }

  byBroker(asOf: string, currency: string): Map<number, PortfolioAllTime> {
    const run = this.run(currency, {});
    return this.brokersOf(run, asOf, run.trades(asOf));
  }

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

  totalsOn(days: string[], currency: string, scope: PortfolioScope = {}): (PortfolioTotals & { date: string })[] {
    if (days.length === 0) return [];
    const sorted = [...new Set(days)].sort((a, b) => a.localeCompare(b));
    const run = this.run(currency, scope);
    const { states } = run.replay(sorted[sorted.length - 1], sorted);
    return sorted.map((date, index) => ({ date, ...run.value(states[index], date).totals }));
  }

  private warnings(state: State, missing: PortfolioWarnings['missing_prices']): PortfolioWarnings {
    return { unconverted: state.unconverted, oversold: state.oversold, missing_prices: missing };
  }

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

function monthEnds(period: DateRange): string[] {
  const ends: string[] = [];
  for (let end = monthEnd(period.from); end < period.to; end = monthEnd(addDays(end, 1))) ends.push(end);
  ends.push(period.to);
  return ends;
}

function heldOf(trades: Trade[]): { stocks: number; brokers: number } {
  const quantities = new Map<string, { broker_id: number; stock_id: number; quantity: number }>();
  for (const trade of trades) {
    const key = `${trade.broker_id}:${trade.stock_id}`;
    const position = quantities.get(key) ?? { broker_id: trade.broker_id, stock_id: trade.stock_id, quantity: 0 };
    if (trade.operation === 'buy') position.quantity += trade.quantity;
    else {
      const held = position.quantity > SOLD_OUT_DECIMAL_DUST ? position.quantity : 0;
      position.quantity = held - Math.min(trade.quantity, held);
    }
    if (position.quantity <= SOLD_OUT_DECIMAL_DUST) position.quantity = 0;
    quantities.set(key, position);
  }
  const open = [...quantities.values()].filter((position) => position.quantity > SOLD_OUT_DECIMAL_DUST);
  return {
    stocks: new Set(open.map((position) => position.stock_id)).size,
    brokers: new Set(open.map((position) => position.broker_id)).size,
  };
}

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

class Run {
  constructor(
    private readonly investments: ReadRepository<InvestmentListRow>,
    private readonly prices: ReadRepository<StockPriceDto>,
    private readonly stocks: Map<number, StockDto>,
    private readonly rates: RateLookup,
    private readonly currency: string,
    private readonly scope: PortfolioScope,
    private readonly closesByStockDay = new Map<string, { date: string; close: number } | null>(),
  ) {}

  scoped(scope: PortfolioScope): Run {
    return new Run(this.investments, this.prices, this.stocks, this.rates, this.currency, scope, this.closesByStockDay);
  }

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
        { column: 'operation', order: 'asc', rank: investmentOperations },
        { column: 'id', order: 'asc' },
      ],
    });
  }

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

  private buy(holding: Holding, trade: Trade): void {
    if (holding.quantity <= SOLD_OUT_DECIMAL_DUST) holding.trade_currency = trade.original_currency;
    else if (holding.trade_currency !== trade.original_currency) holding.price_gain_unknown = true;
    if (trade.amount === null) holding.price_gain_unknown = true;
    holding.quantity += trade.quantity;
    holding.cost += trade.amount ?? 0;
    holding.cost_in_trade_currency += trade.original_amount;
    holding.invested += trade.amount ?? 0;
  }

  private sell(holding: Holding, trade: Trade): { gain: Gain; oversold: number } {
    const held = holding.quantity > SOLD_OUT_DECIMAL_DUST ? holding.quantity : 0;
    const sold = Math.min(trade.quantity, held);
    const oversold = trade.quantity - sold > SOLD_OUT_DECIMAL_DUST ? trade.quantity - sold : 0;
    holding.proceeds += trade.amount ?? 0;
    if (sold === 0) return { gain: { gain: 0, price_gain: 0, fx_gain: 0 }, oversold };
    const share = sold / held;
    const basis = holding.cost * share;
    const basisInTradeCurrency = holding.cost_in_trade_currency * share;
    const received = trade.amount ?? 0;
    const gain = (received * sold) / trade.quantity - basis;
    const rate =
      holding.price_gain_unknown || trade.amount === null || holding.trade_currency !== trade.original_currency
        ? null
        : this.rates.rate(trade.original_currency, this.currency, trade.date);
    const price_gain = rate
      ? ((trade.original_amount * sold) / trade.quantity - basisInTradeCurrency) * rate.rate
      : null;
    const result: Gain = { gain, price_gain, fx_gain: price_gain === null ? null : gain - price_gain };
    holding.realized = addGains([holding.realized, result]);
    holding.quantity -= sold;
    holding.cost -= basis;
    holding.cost_in_trade_currency -= basisInTradeCurrency;
    if (holding.quantity <= SOLD_OUT_DECIMAL_DUST) Object.assign(holding, closedHolding());
    return { gain: result, oversold };
  }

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

  private position(
    holding: Holding,
    day: string,
    unvaluedInto: PortfolioWarnings['missing_prices'],
  ): PortfolioPosition {
    const stock = this.stocks.get(holding.stock_id);
    const open = holding.quantity > SOLD_OUT_DECIMAL_DUST;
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
      unvaluedInto.push({ stock_id: holding.stock_id, ticker: base.ticker, reason });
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
      holding.price_gain_unknown || holding.trade_currency !== stock.currency
        ? null
        : (holding.quantity * close.close - holding.cost_in_trade_currency) * rate.rate;
    return {
      ...base,
      close: close.close,
      price_date: close.date,
      market_value,
      unrealized: { gain, price_gain, fx_gain: price_gain === null ? null : gain - price_gain },
    };
  }

  private closeOn(stockId: number, day: string): { date: string; close: number } | null {
    const key = `${stockId}:${day}`;
    if (!this.closesByStockDay.has(key)) {
      const first = (range: { lte: string } | { gte: string; lte: string }, order: 'asc' | 'desc') =>
        this.prices.list(
          {
            filter: { stock_id: stockId },
            ranges: [{ column: 'date', ...range }],
            sort: [{ column: 'date', order }],
            page: 1,
            size: 1,
          },
          TOTAL_KNOWN_TO_SKIP_COUNT,
        ).items[0];
      const row = first({ lte: day }, 'desc') ?? first({ gte: day, lte: addDays(day, FIRST_CLOSE_REACH_DAYS) }, 'asc');
      this.closesByStockDay.set(key, row ? { date: row.date, close: row.close } : null);
    }
    return this.closesByStockDay.get(key) ?? null;
  }

  private ticker(stockId: number): string {
    return this.stocks.get(stockId)?.ticker ?? '';
  }
}

function emptyHolding(stockId: number): Holding {
  return {
    stock_id: stockId,
    ...closedHolding(),
    invested: 0,
    proceeds: 0,
    realized: { gain: 0, price_gain: 0, fx_gain: 0 },
  };
}

function closedHolding(): Pick<
  Holding,
  'quantity' | 'cost' | 'cost_in_trade_currency' | 'trade_currency' | 'price_gain_unknown'
> {
  return { quantity: 0, cost: 0, cost_in_trade_currency: 0, trade_currency: null, price_gain_unknown: false };
}
