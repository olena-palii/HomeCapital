import { describe, it, expect, beforeAll } from 'vitest';
import { unwrap } from '../unit/helpers';
import { days } from '../unit/rates/helpers';
import { setup } from '../unit/transfers/helpers';

const LIMIT_MS = 200;
const CURRENCIES = ['EUR', 'USD', 'UAH', 'CZK'];
/** Every day of the data: about 10 years before the test clock's today, 2026-03-15. */
const DATES = days('2016-03-15', '2026-03-14');
const CATEGORIES = ['Salary', 'Rent', 'Bonus', 'Interest', 'Gifts', 'Prizes'];
const STOCKS = Array.from({ length: 50 }, (_, i) => `S${String(i + 1).padStart(2, '0')}`);
const INCOMES = 20_000;
const DIVIDENDS = 5_000;
/** External fees, and as many taxes linked to the records: four in five on incomes, the rest on dividends. */
const FEES = 5_000;
const YEAR = { currency: 'EUR', from: '2025-01-01', to: '2025-12-31' };
const ALL_YEARS = { currency: 'EUR', from: 2016, to: 2026, current_period: { from: '2026-01-01', to: '2026-03-14' } };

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
describe('Income reports on 10 years of data', () => {
  const { services } = setup();
  const reports = services.incomeReports;

  beforeAll(() => {
    const { rates, stocks, incomes, dividends, incomeCategories, commissions, taxes, fees } = services;
    rates.import([
      ['date', 'from_currency', 'to_currency', 'rate'],
      ...DATES.flatMap((date) => [
        [date, 'EUR', 'USD', '1.1'],
        [date, 'EUR', 'UAH', '45'],
        [date, 'EUR', 'CZK', '25'],
      ]),
    ]);
    unwrap(services.institutions.create({ name: 'Interactive Brokers', code: 'IBKR', kind: 'broker' }));
    stocks.import([['ticker', 'currency'], ...STOCKS.map((ticker) => [ticker, 'USD'])]);
    incomeCategories.import([['name'], ...CATEGORIES.map((name) => [name])]);
    // Four categories with a rate, two without.
    for (const category of incomeCategories
      .list({ size: 10 })
      .items.filter((c) => c.name !== 'Gifts' && c.name !== 'Prizes'))
      unwrap(incomeCategories.setTaxes(category.id, [{ year: 2016, tax_rate: 5 + category.id }]));
    const incomeIds = incomes.import(
      [
        ['date', 'original_amount', 'original_currency', 'category', 'passive'],
        ...Array.from({ length: INCOMES }, (_, n) => [
          dayOf(n, INCOMES),
          String(1000 + (n % 500)),
          CURRENCIES[n % 4],
          CATEGORIES[n % 6],
          n % 3 === 0 ? 'true' : 'false',
        ]),
      ],
      { rowIds: true },
    ).ids;
    const dividendIds = dividends.import(
      [
        ['date', 'broker', 'stock', 'original_amount', 'original_currency'],
        ...Array.from({ length: DIVIDENDS }, (_, n) => [
          dayOf(n, DIVIDENDS),
          'IBKR',
          STOCKS[n % 50],
          String(10 + (n % 90)),
          n % 5 === 0 ? 'EUR' : 'USD',
        ]),
      ],
      { rowIds: true },
    ).ids;
    /** The record of the `n`-th fee: every fourth income, then every dividend. */
    const recordOf = (n: number): [string, string, string] =>
      n < (FEES * 4) / 5
        ? ['incomes', String(n * 5 + 1), dayOf(n * 5, INCOMES)]
        : ['dividends', String(n - (FEES * 4) / 5 + 1), dayOf(n - (FEES * 4) / 5, DIVIDENDS)];
    const linkIds = { incomes: incomeIds, dividends: dividendIds };
    const externalIds = commissions.import(
      [
        ['date', 'original_amount', 'original_currency', 'external'],
        ...Array.from({ length: FEES }, (_, n) => [recordOf(n)[2], '5', 'EUR', 'true']),
      ],
      { rowIds: true },
    ).ids;
    expect(
      fees.importLinks(
        'commissions',
        [
          ['commission_row', 'record', 'record_row'],
          ...Array.from({ length: FEES }, (_, n) => [String(n + 1), recordOf(n)[0], recordOf(n)[1]]),
        ],
        { commissions: externalIds, ...linkIds },
      ),
    ).toMatchObject({ failed: 0 });
    const taxIds = taxes.import(
      [
        ['date', 'original_amount', 'original_currency', 'withheld'],
        ...Array.from({ length: FEES }, (_, n) => [recordOf(n)[2], '50', 'EUR', 'true']),
      ],
      { rowIds: true },
    ).ids;
    expect(
      fees.importLinks(
        'taxes',
        [
          ['tax_row', 'record', 'record_row'],
          ...Array.from({ length: FEES }, (_, n) => [String(n + 1), recordOf(n)[0], recordOf(n)[1]]),
        ],
        { taxes: taxIds, ...linkIds },
      ),
    ).toMatchObject({ failed: 0 });
  }, 600_000);

  it('summary of a year answers quickly', () => {
    const summary = unwrap(timed(() => reports.summary(YEAR)));
    expect(summary.rows).toHaveLength(7);
    expect(summary.totals.count).toBeGreaterThan(2000);
  });

  it('monthlySummary of a year answers quickly', () => {
    expect(unwrap(timed(() => reports.monthlySummary(YEAR))).rows).toHaveLength(7);
  });

  it('monthlyTimeline of a year answers quickly', () => {
    expect(unwrap(timed(() => reports.monthlyTimeline(YEAR))).by_row).toHaveLength(7);
  });

  it('currencyMix of a year answers quickly', () => {
    expect(unwrap(timed(() => reports.currencyMix(YEAR))).rows).toHaveLength(4);
  });

  it('topIncomes of a year answers quickly', () => {
    expect(unwrap(timed(() => reports.topIncomes({ ...YEAR, limit: 50 })))).toHaveLength(50);
  });

  it('totals of a year answers quickly', () => {
    expect(timed(() => reports.totals(YEAR, 'EUR')).gross).toBeGreaterThan(0);
  });

  it('history of all the years answers quickly', () => {
    expect(unwrap(timed(() => reports.history(ALL_YEARS)))).toHaveLength(11);
  });

  it('categoryHistory of all the years answers quickly', () => {
    expect(unwrap(timed(() => reports.categoryHistory(ALL_YEARS))).rows).toHaveLength(7);
  });
});
