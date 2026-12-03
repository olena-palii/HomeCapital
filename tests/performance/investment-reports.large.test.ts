import { describe, it, expect, beforeAll } from 'vitest';
import { unwrap } from '../unit/helpers';
import { days } from '../unit/rates/helpers';
import { setup } from '../unit/transfers/helpers';

const LIMIT_MS = 200;
const CURRENCIES = ['EUR', 'USD', 'UAH', 'CZK'];
/** Every day of the data: about 10 years before the test clock's today, 2026-03-15. */
const DATES = days('2016-03-15', '2026-03-14');
/** The weekdays of the data: the days with a close. */
const TRADING_DAYS = DATES.filter((date) => ![0, 6].includes(new Date(`${date}T00:00:00Z`).getUTCDay()));
const STOCKS = Array.from({ length: 50 }, (_, i) => `S${String(i + 1).padStart(2, '0')}`);
const ASSET_CLASSES = ['equities', 'bonds', 'reit', 'commodities', ''];
const BROKERS = ['IBKR', 'FF', 'TR'];
const INVESTMENTS = 5_000;
const DIVIDENDS = 5_000;
/** Of the 5,000 fees: commissions on trades, taxes on dividends, service commissions, and taxes on trades. */
const TRADE_COMMISSIONS = 2_000;
const DIVIDEND_TAXES = 1_500;
const SERVICE_COMMISSIONS = 1_000;
const TRADE_TAXES = 500;
const YEAR = { currency: 'EUR', from: '2025-01-01', to: '2025-12-31' };
const ALL_YEARS = { currency: 'EUR', from: 2016, to: 2026, current_period: { from: '2026-01-01', to: '2026-03-14' } };
const AS_OF = '2026-03-14';

/** The day of the `n`-th of `count` records spread evenly over the data. */
const dayOf = (n: number, count: number) => DATES[Math.floor((n * DATES.length) / count)];

/** Runs a report and fails when it takes `LIMIT_MS` or longer. */
function timed<T>(run: () => T): T {
  const start = performance.now();
  const result = run();
  expect(performance.now() - start).toBeLessThan(LIMIT_MS);
  return result;
}

/** One dataset of about 10 years shared by the tests, one report per test so each reports its own duration. */
describe('Investment reports on 10 years of data', () => {
  const { services } = setup();
  const reports = services.investmentReports;

  beforeAll(() => {
    const { rates, stocks, stockPrices, investments, dividends, commissions, taxes, fees } = services;
    rates.import([
      ['date', 'from_currency', 'to_currency', 'rate'],
      ...DATES.flatMap((date) => [
        [date, 'EUR', 'USD', '1.1'],
        [date, 'EUR', 'UAH', '45'],
        [date, 'EUR', 'CZK', '25'],
      ]),
    ]);
    for (const [name, code] of [
      ['Interactive Brokers', 'IBKR'],
      ['Freedom Finance', 'FF'],
      ['Trade Republic', 'TR'],
    ])
      unwrap(services.institutions.create({ name, code, kind: 'broker' }));
    stocks.import([
      ['ticker', 'currency', 'asset_class'],
      ...STOCKS.map((ticker, s) => [ticker, s % 3 === 0 ? 'EUR' : 'USD', ASSET_CLASSES[s % 5]]),
    ]);
    stockPrices.import([
      ['date', 'stock', 'close'],
      ...TRADING_DAYS.flatMap((date, d) => STOCKS.map((stock, s) => [date, stock, String(50 + s + (d % 100) / 10)])),
    ]);
    // Per stock and broker, three buys of 2 for each sale of 1: positions only grow.
    const investmentIds = investments.import(
      [
        ['date', 'broker', 'stock', 'operation', 'quantity', 'price', 'original_currency'],
        ...Array.from({ length: INVESTMENTS }, (_, n) => [
          dayOf(n, INVESTMENTS),
          BROKERS[n % 3],
          STOCKS[n % 50],
          Math.floor(n / 150) % 4 === 3 ? 'sell' : 'buy',
          Math.floor(n / 150) % 4 === 3 ? '1' : '2',
          String(50 + (n % 50)),
          n % 5 === 0 ? 'EUR' : 'USD',
        ]),
      ],
      { rowIds: true },
    ).ids;
    const dividendIds = dividends.import(
      [
        ['date', 'original_amount', 'original_currency', 'broker', 'stock'],
        ...Array.from({ length: DIVIDENDS }, (_, n) => [
          dayOf(n, DIVIDENDS),
          String(5 + (n % 40)),
          n % 3 === 0 ? 'EUR' : 'USD',
          BROKERS[n % 3],
          STOCKS[(n * 7) % 50],
        ]),
      ],
      { rowIds: true },
    ).ids;
    const tradeCommissionIds = commissions.import(
      [
        ['date', 'original_amount', 'original_currency', 'type', 'investment'],
        ...Array.from({ length: TRADE_COMMISSIONS }, (_, n) => [
          dayOf(Math.floor((n * INVESTMENTS) / TRADE_COMMISSIONS), INVESTMENTS),
          '1',
          'EUR',
          'unknown',
          'true',
        ]),
      ],
      { rowIds: true },
    ).ids;
    expect(
      fees.importLinks(
        'commissions',
        [
          ['commission_row', 'record', 'record_row'],
          ...Array.from({ length: TRADE_COMMISSIONS }, (_, n) => [
            String(n + 1),
            'investments',
            String(Math.floor((n * INVESTMENTS) / TRADE_COMMISSIONS) + 1),
          ]),
        ],
        { commissions: tradeCommissionIds, investments: investmentIds },
      ),
    ).toMatchObject({ failed: 0 });
    commissions.import([
      ['date', 'original_amount', 'original_currency', 'type', 'institution', 'investment'],
      ...Array.from({ length: SERVICE_COMMISSIONS }, (_, n) => [
        dayOf(n, SERVICE_COMMISSIONS),
        n % 40 === 0 ? '-2' : '3',
        CURRENCIES[n % 4],
        'broker',
        BROKERS[n % 3],
        'true',
      ]),
    ]);
    const dividendTaxIds = taxes.import(
      [
        ['date', 'original_amount', 'original_currency', 'withheld'],
        ...Array.from({ length: DIVIDEND_TAXES }, (_, n) => [
          dayOf(Math.floor((n * DIVIDENDS) / DIVIDEND_TAXES), DIVIDENDS),
          '1.5',
          'EUR',
          'true',
        ]),
      ],
      { rowIds: true },
    ).ids;
    expect(
      fees.importLinks(
        'taxes',
        [
          ['tax_row', 'record', 'record_row'],
          ...Array.from({ length: DIVIDEND_TAXES }, (_, n) => [
            String(n + 1),
            'dividends',
            String(Math.floor((n * DIVIDENDS) / DIVIDEND_TAXES) + 1),
          ]),
        ],
        { taxes: dividendTaxIds, dividends: dividendIds },
      ),
    ).toMatchObject({ failed: 0 });
    const tradeTaxIds = taxes.import(
      [
        ['date', 'original_amount', 'original_currency', 'withheld'],
        ...Array.from({ length: TRADE_TAXES }, (_, n) => [dayOf(n * 10, INVESTMENTS), '0.5', 'EUR', 'true']),
      ],
      { rowIds: true },
    ).ids;
    expect(
      fees.importLinks(
        'taxes',
        [
          ['tax_row', 'record', 'record_row'],
          ...Array.from({ length: TRADE_TAXES }, (_, n) => [String(n + 1), 'investments', String(n * 10 + 1)]),
        ],
        { taxes: tradeTaxIds, investments: investmentIds },
      ),
    ).toMatchObject({ failed: 0 });
  }, 600_000);

  it('summary of a year answers quickly', () => {
    const summary = unwrap(timed(() => reports.summary(YEAR)));
    expect(summary.trade_count).toBeGreaterThan(400);
    expect(summary.stocks).toBe(50);
    expect(summary.brokers).toBe(3);
    expect(summary.dividends.count).toBeGreaterThan(400);
    expect(summary.taxes).toBeGreaterThan(0);
    expect(summary.missing_prices).toEqual([]);
  });

  it('holdings by stock of a year answers quickly', () => {
    expect(unwrap(timed(() => reports.holdings({ ...YEAR, group_by: 'stock' }))).rows).toHaveLength(50);
  });

  it('holdings by asset class of a year answers quickly', () => {
    expect(unwrap(timed(() => reports.holdings({ ...YEAR, group_by: 'asset_class' }))).rows).toHaveLength(5);
  });

  it('holdings by broker of a year answers quickly', () => {
    expect(unwrap(timed(() => reports.holdings({ ...YEAR, group_by: 'broker' }))).rows).toHaveLength(3);
  });

  it('monthlyTimeline of a year answers quickly', () => {
    expect(unwrap(timed(() => reports.monthlyTimeline(YEAR))).points).toHaveLength(12);
  });

  it('currencyMix of a year answers quickly', () => {
    expect(unwrap(timed(() => reports.currencyMix(YEAR))).rows).toHaveLength(2);
  });

  it('commissions of a year answers quickly', () => {
    expect(unwrap(timed(() => reports.commissions(YEAR))).rows).toHaveLength(3);
  });

  it('dividends of a year answers quickly', () => {
    expect(unwrap(timed(() => reports.dividends(YEAR))).rows).toHaveLength(50);
  });

  it('totals of a year answers quickly', () => {
    expect(timed(() => reports.totals(YEAR, 'EUR')).buys).toBeGreaterThan(0);
  });

  it('history of all the years answers quickly', () => {
    expect(unwrap(timed(() => reports.history(ALL_YEARS)))).toHaveLength(11);
  });

  it('trends of all the years answers quickly', () => {
    expect(unwrap(timed(() => reports.trends(ALL_YEARS))).rows).toHaveLength(4);
  });

  it('allTime by stock answers quickly', () => {
    expect(
      unwrap(timed(() => reports.allTime({ as_of: AS_OF, currency: 'EUR', group_by: 'stock' }))).rows,
    ).toHaveLength(50);
  });

  it('allTime by asset class answers quickly', () => {
    expect(
      unwrap(timed(() => reports.allTime({ as_of: AS_OF, currency: 'EUR', group_by: 'asset_class' }))).rows,
    ).toHaveLength(5);
  });

  it('allTime by broker answers quickly', () => {
    expect(
      unwrap(timed(() => reports.allTime({ as_of: AS_OF, currency: 'EUR', group_by: 'broker' }))).rows,
    ).toHaveLength(3);
  });
});
