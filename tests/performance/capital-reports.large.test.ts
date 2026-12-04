import { describe, it, expect, beforeAll } from 'vitest';
import { CASH_INSTITUTION_ID } from '@services';
import { unwrap } from '../unit/helpers';
import { days } from '../unit/rates/helpers';
import { newBalanceServices } from '../unit/balances/helpers';

const LIMIT_MS = 200;
const CURRENCIES = ['EUR', 'USD', 'UAH', 'CZK'];
/** Every day of the data: about 10 years before the test clock's today, 2026-03-15. */
const DATES = days('2016-03-15', '2026-03-14');
/** The days a stock has a close: Monday to Friday. */
const TRADING_DAYS = DATES.filter((date) => ![0, 6].includes(new Date(`${date}T00:00:00Z`).getUTCDay()));
/** The last day of every month of the data. */
const MONTH_ENDS = DATES.filter((date, index) => DATES[index + 1]?.slice(0, 7) !== date.slice(0, 7));
const INCOME_CATEGORIES = ['Salary', 'Rent', 'Bonus', 'Interest'];
const EXPENSE_CATEGORIES = Array.from({ length: 20 }, (_, i) => `Category ${i + 1}`);
const STOCKS = Array.from({ length: 50 }, (_, i) => `S${String(i + 1).padStart(2, '0')}`);
/** 30 accounts: 10 at each of two banks, 5 money accounts at the broker, 5 of Cash. */
const ACCOUNTS = [
  ...Array.from({ length: 10 }, (_, i) => ['Monobank', `Mono ${i + 1}`]),
  ...Array.from({ length: 10 }, (_, i) => ['PrivatBank', `Privat ${i + 1}`]),
  ...Array.from({ length: 5 }, (_, i) => ['Interactive Brokers', `IBKR ${i + 1}`]),
  ...Array.from({ length: 5 }, (_, i) => ['Cash', `Cash ${i + 1}`]),
];
const INCOMES = 20_000;
const EXPENSES = 50_000;
const INVESTMENTS = 5_000;
const YEAR = { currency: 'EUR', from: '2025-01-01', to: '2025-12-31' };
const ALL_YEARS = { currency: 'EUR', from: 2016, to: 2026, current_period: { from: '2026-01-01', to: '2026-03-14' } };

/** The day of the `n`-th of `count` records spread evenly over the data. */
const dayOf = (n: number, count: number) => DATES[Math.floor((n * DATES.length) / count)];

/** Runs a report and fails when it takes `limit` ms or longer. */
function timed<T>(run: () => T, limit = LIMIT_MS): T {
  const start = performance.now();
  const result = run();
  expect(performance.now() - start).toBeLessThan(limit);
  return result;
}

/** One dataset of about 10 years shared by the tests, one report per test so each reports its own duration. */
describe('Capital reports on 10 years of data', () => {
  const services = newBalanceServices();
  const reports = services.capitalReports;

  beforeAll(() => {
    const { rates, stocks, stockPrices, incomes, expenses, investments, balances } = services;
    rates.import([
      ['date', 'from_currency', 'to_currency', 'rate'],
      ...DATES.flatMap((date) => [
        [date, 'EUR', 'USD', '1.1'],
        [date, 'EUR', 'UAH', '45'],
        [date, 'EUR', 'CZK', '25'],
      ]),
    ]);
    const institutions = new Map<string, number>([['Cash', CASH_INSTITUTION_ID]]);
    for (const [name, code, kind] of [
      ['Monobank', null, 'bank'],
      ['PrivatBank', null, 'bank'],
      ['Interactive Brokers', 'IBKR', 'broker'],
    ] as const)
      institutions.set(name, unwrap(services.institutions.create({ name, code, kind })).id);
    for (const [institution, name] of ACCOUNTS)
      unwrap(services.accounts.create({ institution_id: institutions.get(institution), name }));
    // A balance of every account at the end of every month; every third account also holds USD.
    expect(
      balances.import([
        ['date', 'institution', 'account', 'original_amount', 'original_currency'],
        ...MONTH_ENDS.flatMap((date, m) =>
          ACCOUNTS.flatMap(([institution, name], a) => [
            [date, institution, name, String(1000 + a * 10 + m), 'EUR'],
            ...(a % 3 === 0 ? [[date, institution, name, String(500 + m), 'USD']] : []),
          ]),
        ),
      ]),
    ).toMatchObject({ failed: 0 });
    stocks.import([['ticker', 'currency'], ...STOCKS.map((ticker, s) => [ticker, s % 3 === 0 ? 'EUR' : 'USD'])]);
    stockPrices.import([
      ['date', 'stock', 'close'],
      ...TRADING_DAYS.flatMap((date, d) => STOCKS.map((stock, s) => [date, stock, String(50 + s + (d % 100) / 10)])),
    ]);
    // Three buys of 2 for each sale of 1 per stock: positions only grow.
    investments.import([
      ['date', 'broker', 'stock', 'operation', 'quantity', 'price', 'original_currency'],
      ...Array.from({ length: INVESTMENTS }, (_, n) => [
        dayOf(n, INVESTMENTS),
        'IBKR',
        STOCKS[n % 50],
        Math.floor(n / 50) % 4 === 3 ? 'sell' : 'buy',
        Math.floor(n / 50) % 4 === 3 ? '1' : '2',
        String(50 + (n % 50)),
        n % 5 === 0 ? 'EUR' : 'USD',
      ]),
    ]);
    services.incomeCategories.import([['name'], ...INCOME_CATEGORIES.map((name) => [name])]);
    for (const category of services.incomeCategories.list({ size: 10 }).items)
      unwrap(
        services.incomeCategories.setTaxes(
          category.id,
          Array.from({ length: 11 }, (_, i) => ({ year: 2016 + i, tax_rate: 10 + (category.id % 3) * 5 })),
        ),
      );
    incomes.import([
      ['date', 'original_amount', 'original_currency', 'category', 'passive'],
      ...Array.from({ length: INCOMES }, (_, n) => [
        dayOf(n, INCOMES),
        String(1000 + (n % 500)),
        CURRENCIES[n % 4],
        INCOME_CATEGORIES[n % 4],
        n % 3 === 0 ? 'true' : 'false',
      ]),
    ]);
    services.categories.import([['name'], ...EXPENSE_CATEGORIES.map((name) => [name])]);
    expect(
      expenses.import([
        ['date', 'original_amount', 'original_currency', 'category', 'mandatory', 'regular'],
        ...Array.from({ length: EXPENSES }, (_, n) => [
          dayOf(n, EXPENSES),
          String(n % 100 === 0 ? -5 : 1 + (n % 997) / 10),
          CURRENCIES[n % 4],
          EXPENSE_CATEGORIES[n % 20],
          String(n % 2 === 0),
          String(n % 3 === 0),
        ]),
      ]),
    ).toMatchObject({ failed: 0 });
  }, 600_000);

  it('summary of a year answers quickly', () => {
    const summary = unwrap(timed(() => reports.summary(YEAR)));
    expect(summary.end.investments).toBeGreaterThan(0);
    expect(summary.end.banks).toBeGreaterThan(0);
    expect(summary.end.cash).toBeGreaterThan(0);
    expect(summary.end.taxes_due).toBeGreaterThan(0);
    expect(summary.accounts).toBe(30);
    expect(summary.monthly_expenses).toBeGreaterThan(0);
    expect(summary.unconverted.count).toBe(0);
  });

  it('accounts of a year answers quickly', () => {
    expect(unwrap(timed(() => reports.accounts(YEAR))).rows).toHaveLength(30);
  });

  it('monthlyTimeline of a year answers quickly', () => {
    expect(unwrap(timed(() => reports.monthlyTimeline(YEAR))).points).toHaveLength(12);
  });

  it('runwayScenarios of a year answers quickly', () => {
    const report = unwrap(timed(() => reports.runwayScenarios(YEAR)));
    expect(report.net_passive_monthly).toBeGreaterThan(0);
    expect(report.scenarios).toHaveLength(3);
  });

  it('history of all the years answers quickly', () => {
    expect(unwrap(timed(() => reports.history(ALL_YEARS)))).toHaveLength(11);
  });

  it('trends of all the years answers quickly', () => {
    expect(unwrap(timed(() => reports.trends(ALL_YEARS))).rows).toHaveLength(4);
  });

  it('totals of a day answers quickly', () => {
    expect(timed(() => reports.totals(YEAR.to, 'EUR')).net_worth).toBeGreaterThan(0);
  });
});
