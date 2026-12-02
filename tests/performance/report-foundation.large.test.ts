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
const BROKERS = ['IBKR', 'FF', 'TR'];
const INVESTMENTS = 20_000;
const INCOMES = 20_000;
const EXTERNAL_FEES = 5_000;
const TRANSFERS = 5_000;
const TAXES = 2_000;
const EXPENSES = 20_000;
const YEAR = { from: '2025-01-01', to: '2025-12-31' };
const AS_OF = '2026-03-14';

/** The day of the `n`-th of `count` records spread evenly over the data. */
const dayOf = (n: number, count: number) => DATES[Math.floor((n * DATES.length) / count)];

/** Runs a calculation and fails when it takes `LIMIT_MS` or longer. */
function timed<T>(run: () => T): T {
  const start = performance.now();
  const result = run();
  expect(performance.now() - start).toBeLessThan(LIMIT_MS);
  return result;
}

/** One dataset of about 10 years shared by the tests, one calculation per test so each reports its own duration. */
describe('Shared report calculations on 10 years of data', () => {
  const { services } = setup();
  let incomeIdsOfYear: number[] = [];

  beforeAll(() => {
    const { rates, stocks, stockPrices, investments, incomes, incomeCategories, commissions, taxes } = services;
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
    stocks.import([['ticker', 'currency'], ...STOCKS.map((ticker) => [ticker, 'USD'])]);
    stockPrices.import([
      ['date', 'stock', 'close'],
      ...TRADING_DAYS.flatMap((date, d) => STOCKS.map((stock, s) => [date, stock, String(50 + s + (d % 100) / 10)])),
    ]);
    // Per stock and broker, three buys of 2 for each sale of 1: positions only grow.
    investments.import([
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
    ]);
    /** Links the imported commissions to their records, and checks every link was made. */
    const link = (rows: string[][], ids: Parameters<typeof services.fees.importLinks>[2]) =>
      expect(services.fees.importLinks('commissions', rows, ids)).toMatchObject({ failed: 0 });
    const categories = ['Salary', 'Rent', 'Bonus', 'Interest'];
    incomeCategories.import([['name'], ...categories.map((name) => [name])]);
    for (const category of incomeCategories.list({ size: 10 }).items)
      unwrap(incomeCategories.setTaxes(category.id, [{ year: 2016, tax_rate: 5 + category.id }]));
    const incomeIds = incomes.import(
      [
        ['date', 'original_amount', 'original_currency', 'category'],
        ...Array.from({ length: INCOMES }, (_, n) => [
          dayOf(n, INCOMES),
          String(1000 + (n % 500)),
          CURRENCIES[n % 4],
          categories[n % 4],
        ]),
      ],
      { rowIds: true },
    ).ids;
    // An External fee on every fourth income.
    const externalIds = commissions.import(
      [
        ['date', 'original_amount', 'original_currency', 'external'],
        ...Array.from({ length: EXTERNAL_FEES }, (_, n) => [
          dayOf(n * 4, INCOMES),
          '5',
          CURRENCIES[(n * 4) % 4],
          'true',
        ]),
      ],
      { rowIds: true },
    ).ids;
    link(
      [
        ['commission_row', 'record', 'record_row'],
        ...Array.from({ length: EXTERNAL_FEES }, (_, n) => [String(n + 1), 'incomes', String(n * 4 + 1)]),
      ],
      { commissions: externalIds, incomes: incomeIds },
    );
    // Transfers from EUR to USD that lose a little, every second one with a fee.
    const transferIds = services.transfers.import(
      [
        [
          ...['from_institution', 'from_account', 'sent_date', 'sent_amount', 'sent_currency'],
          ...['to_institution', 'to_account', 'received_date', 'received_amount', 'received_currency'],
        ],
        ...Array.from({ length: TRANSFERS }, (_, n) => {
          const date = dayOf(n, TRANSFERS);
          return ['Monobank', 'Black', date, '100', 'EUR', 'Monobank', 'White', date, String(109 - (n % 3)), 'USD'];
        }),
      ],
      { rowIds: true },
    ).ids;
    const transferFeeIds = commissions.import(
      [
        ['date', 'original_amount', 'original_currency'],
        ...Array.from({ length: TRANSFERS / 2 }, (_, n) => [dayOf(n * 2, TRANSFERS), '1', 'EUR']),
      ],
      { rowIds: true },
    ).ids;
    link(
      [
        ['commission_row', 'record', 'record_row'],
        ...Array.from({ length: TRANSFERS / 2 }, (_, n) => [String(n + 1), 'transfers', String(n * 2 + 1)]),
      ],
      { commissions: transferFeeIds, transfers: transferIds },
    );
    taxes.import([
      ['date', 'original_amount', 'original_currency', 'type'],
      ...Array.from({ length: TAXES }, (_, n) => [dayOf(n, TAXES), '300', CURRENCIES[n % 4], 'tax']),
    ]);
    const expenseCategories = Array.from({ length: 20 }, (_, i) => `Category ${i + 1}`);
    services.expenses.import([
      ['date', 'original_amount', 'original_currency', 'category'],
      ...Array.from({ length: EXPENSES }, (_, n) => [
        dayOf(n, EXPENSES),
        String(1 + (n % 997) / 10),
        CURRENCIES[n % 4],
        expenseCategories[n % 20],
      ]),
    ]);
    incomeIdsOfYear = incomes.list({ date_from: YEAR.from, date_to: YEAR.to, size: INCOMES }).items.map((i) => i.id);
  }, 600_000);

  it('periodSummary of a year answers quickly', () => {
    const summary = timed(() => services.portfolio.periodSummary(YEAR, 'EUR'));
    expect(summary.months).toHaveLength(12);
    expect(summary.trade_count).toBeGreaterThan(1500);
    expect(summary.missing_prices).toEqual([]);
  });

  it('allTime answers quickly', () => {
    const all = timed(() => services.portfolio.allTime(AS_OF, 'EUR'));
    expect(all.positions).toHaveLength(50);
    expect(all.oversold).toEqual([]);
  });

  it('transferHiddenFees of a year answers quickly', () => {
    expect(timed(() => services.fees.transferHiddenFees(YEAR, 'EUR')).items.length).toBeGreaterThan(300);
  });

  it('forTaxYear answers quickly', () => {
    expect(timed(() => services.taxesDue.forTaxYear(2025, 'EUR')).by_category).toHaveLength(4);
  });

  it('externalAdjustments of the incomes of a year answers quickly', () => {
    expect(incomeIdsOfYear.length).toBeGreaterThan(1500);
    const result = timed(() => services.fees.externalAdjustments('incomes', incomeIdsOfYear, 'EUR'));
    expect(result.adjustments.size).toBeGreaterThan(400);
  });

  it('trailingMonthlyAverage answers quickly', () => {
    expect(unwrap(timed(() => services.expenseReports.trailingMonthlyAverage(AS_OF, 'EUR'))).total).toBeGreaterThan(0);
  });
});
