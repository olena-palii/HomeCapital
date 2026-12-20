import { describe, it, expect, beforeAll } from 'vitest';
import { CASH_INSTITUTION_ID } from '@services';
import { unwrap } from '../unit/helpers';
import { days } from '../unit/rates/helpers';
import { newBalanceServices } from '../unit/balances/helpers';
import { storeAccountHistory } from './stored';
import { fastest } from './timing';

const LIMIT_MS = 200;
const CURRENCIES = ['EUR', 'USD', 'UAH', 'CZK'];
const DATES = days('2016-03-15', '2026-03-14');
const TRADING_DAYS = DATES.filter((date) => ![0, 6].includes(new Date(`${date}T00:00:00Z`).getUTCDay()));
const MONTH_ENDS = DATES.filter((date, index) => DATES[index + 1]?.slice(0, 7) !== date.slice(0, 7));
const INCOME_CATEGORIES = ['Salary', 'Rent', 'Bonus', 'Interest'];
const EXPENSE_CATEGORIES = Array.from({ length: 20 }, (_, i) => `Category ${i + 1}`);
const STOCKS = Array.from({ length: 50 }, (_, i) => `S${String(i + 1).padStart(2, '0')}`);
const ACCOUNTS = [
  ...Array.from({ length: 10 }, (_, i) => ['Monobank', `Mono ${i + 1}`]),
  ...Array.from({ length: 10 }, (_, i) => ['PrivatBank', `Privat ${i + 1}`]),
  ...Array.from({ length: 5 }, (_, i) => ['Interactive Brokers', `IBKR ${i + 1}`]),
  ...Array.from({ length: 5 }, (_, i) => ['Cash', `Cash ${i + 1}`]),
];
const INCOMES = 20_000;
const EXPENSES = 50_000;
const INVESTMENTS = 5_000;
const YEARS = {
  currency: 'EUR',
  first: { from: '2024-01-01', to: '2024-12-31' },
  second: { from: '2025-01-01', to: '2025-12-31' },
};

const dayOf = (n: number, count: number) => DATES[Math.floor((n * DATES.length) / count)];

function timed<T>(run: () => T, limit = LIMIT_MS): T {
  const { answer, elapsed } = fastest(run);
  expect(elapsed).toBeLessThan(limit);
  return answer;
}

describe('Comparison reports on 10 years of data', () => {
  const services = newBalanceServices();
  const reports = services.comparisonReports;

  beforeAll(() => {
    const { rates, stocks, stockPrices, incomes, expenses, investments } = services;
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
    const accountIds = ACCOUNTS.map(
      ([institution, name]) =>
        unwrap(services.accounts.create({ institution_id: institutions.get(institution), name })).id,
    );
    storeAccountHistory(services, accountIds, MONTH_ENDS);
    stocks.import([['ticker', 'currency'], ...STOCKS.map((ticker, s) => [ticker, s % 3 === 0 ? 'EUR' : 'USD'])]);
    stockPrices.import([
      ['date', 'stock', 'close'],
      ...TRADING_DAYS.flatMap((date, d) => STOCKS.map((stock, s) => [date, stock, String(50 + s + (d % 100) / 10)])),
    ]);
    investments.import([
      ['date', 'broker', 'stock', 'operation', 'quantity', 'original_amount', 'original_currency'],
      ...Array.from({ length: INVESTMENTS }, (_, n) => [
        dayOf(n, INVESTMENTS),
        'IBKR',
        STOCKS[n % 50],
        Math.floor(n / 50) % 4 === 3 ? 'sell' : 'buy',
        Math.floor(n / 50) % 4 === 3 ? '1' : '2',
        String((50 + (n % 50)) * (Math.floor(n / 50) % 4 === 3 ? 1 : 2)),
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

  it('cashFlow of two years answers quickly', () => {
    const report = unwrap(timed(() => reports.cashFlow(YEARS)));
    expect(report.rows).toHaveLength(7);
    expect(report.rows[0].first).toBeGreaterThan(0);
    expect(report.rows[0].second).toBeGreaterThan(0);
  });

  it('capital of two years answers quickly', () => {
    const report = unwrap(timed(() => reports.capital(YEARS)));
    expect(report.net_worth.first).toBeGreaterThan(0);
    expect(report.net_worth.second).toBeGreaterThan(0);
    expect(report.by_currency).toHaveLength(2);
  });

  it('the expenses comparison of two years answers quickly', () => {
    const report = unwrap(timed(() => services.expenseReports.comparison(YEARS)));
    expect(report.rows).toHaveLength(20);
    expect(report.share_shift).toHaveLength(10);
  });
});
