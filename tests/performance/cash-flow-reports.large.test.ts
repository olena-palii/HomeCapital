import { describe, it, expect, beforeAll } from 'vitest';
import { unwrap } from '../unit/helpers';
import { days } from '../unit/rates/helpers';
import { setup } from '../unit/transfers/helpers';

const LIMIT_MS = 200;
/**
 * The limit of `history` alone: it adds up four reports (the incomes, the taxes and fees, the expenses, and the
 * investments) over 10 years, one read of each, and was measured at 231-242 ms.
 */
const HISTORY_LIMIT_MS = 400;
const CURRENCIES = ['EUR', 'USD', 'UAH', 'CZK'];
/** Every day of the data: about 10 years before the test clock's today, 2026-03-15. */
const DATES = days('2016-03-15', '2026-03-14');
const INCOME_CATEGORIES = ['Salary', 'Rent', 'Bonus', 'Interest'];
const EXPENSE_CATEGORIES = Array.from({ length: 20 }, (_, i) => `Category ${i + 1}`);
const STOCKS = Array.from({ length: 50 }, (_, i) => `S${String(i + 1).padStart(2, '0')}`);
const INCOMES = 20_000;
const DIVIDENDS = 5_000;
const EXPENSES = 50_000;
/** Of the taxes and of the commissions, those linked to the incomes: taxes withheld, commissions External. */
const TAXES = 10_000;
const COMMISSIONS = 10_000;
const LINKED = 2_500;
const TRANSFERS = 5_000;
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

/** One dataset of about 10 years of every kind shared by the tests, one report per test so each reports its own duration. */
describe('Cash flow reports on 10 years of data', () => {
  const { services } = setup();
  const reports = services.cashFlowReports;

  beforeAll(() => {
    const { rates, stocks, incomes, dividends, expenses, taxes, commissions, transfers, investments, fees } = services;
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
    services.incomeCategories.import([['name'], ...INCOME_CATEGORIES.map((name) => [name])]);
    services.categories.import([['name'], ...EXPENSE_CATEGORIES.map((name) => [name])]);
    const incomeIds = incomes.import(
      [
        ['date', 'original_amount', 'original_currency', 'category', 'passive'],
        ...Array.from({ length: INCOMES }, (_, n) => [
          dayOf(n, INCOMES),
          String(1000 + (n % 500)),
          CURRENCIES[n % 4],
          INCOME_CATEGORIES[n % 4],
          n % 3 === 0 ? 'true' : 'false',
        ]),
      ],
      { rowIds: true },
    ).ids;
    dividends.import([
      ['date', 'broker', 'stock', 'original_amount', 'original_currency'],
      ...Array.from({ length: DIVIDENDS }, (_, n) => [
        dayOf(n, DIVIDENDS),
        'IBKR',
        STOCKS[n % 50],
        String(10 + (n % 90)),
        n % 5 === 0 ? 'EUR' : 'USD',
      ]),
    ]);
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
    /** The income the `n`-th linked fee goes with: every eighth one, on its day. */
    const incomeOf = (n: number) => ({ row: String(n * 8 + 1), date: dayOf(n * 8, INCOMES) });
    const taxIds = taxes.import(
      [
        ['date', 'original_amount', 'original_currency', 'withheld', 'external'],
        ...Array.from({ length: TAXES }, (_, n) =>
          n < LINKED
            ? [incomeOf(n).date, '50', 'EUR', 'true', n % 2 === 0 ? 'true' : 'false']
            : [dayOf(n, TAXES), String(n % 50 === 0 ? -20 : 50 + (n % 300)), CURRENCIES[n % 4], 'false', 'false'],
        ),
      ],
      { rowIds: true },
    ).ids;
    expect(
      fees.importLinks(
        'taxes',
        [
          ['tax_row', 'record', 'record_row'],
          ...Array.from({ length: LINKED }, (_, n) => [String(n + 1), 'incomes', incomeOf(n).row]),
        ],
        { taxes: taxIds, incomes: incomeIds },
      ),
    ).toMatchObject({ failed: 0 });
    const commissionIds = commissions.import(
      [
        ['date', 'original_amount', 'original_currency', 'type', 'institution', 'account', 'external', 'investment'],
        ...Array.from({ length: COMMISSIONS }, (_, n) => {
          if (n < LINKED) return [incomeOf(n).date, '5', 'EUR', 'banking', '', '', 'true', 'false'];
          const row = [dayOf(n, COMMISSIONS), String(n % 40 === 0 ? -1 : 1 + (n % 20)), 'EUR'];
          if (n % 3 === 0) return [...row, 'broker', 'IBKR', '', 'false', 'true'];
          return [...row, 'banking', 'Monobank', 'Black', 'false', 'false'];
        }),
      ],
      { rowIds: true },
    ).ids;
    expect(
      fees.importLinks(
        'commissions',
        [
          ['commission_row', 'record', 'record_row'],
          ...Array.from({ length: LINKED }, (_, n) => [String(n + 1), 'incomes', incomeOf(n).row]),
        ],
        { commissions: commissionIds, incomes: incomeIds },
      ),
    ).toMatchObject({ failed: 0 });
    // Transfers from EUR to USD that lose a little.
    transfers.import([
      [
        ...['from_institution', 'from_account', 'sent_date', 'sent_amount', 'sent_currency'],
        ...['to_institution', 'to_account', 'received_date', 'received_amount', 'received_currency'],
      ],
      ...Array.from({ length: TRANSFERS }, (_, n) => {
        const date = dayOf(n, TRANSFERS);
        return ['Monobank', 'Black', date, '100', 'EUR', 'Monobank', 'White', date, String(105 - (n % 3)), 'USD'];
      }),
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
  }, 600_000);

  it('summary of a year answers quickly', () => {
    const summary = unwrap(timed(() => reports.summary(YEAR)));
    expect(summary.gross_income).toBeGreaterThan(0);
    expect(summary.expenses).toBeGreaterThan(0);
    expect(summary.hidden_fees).toBeGreaterThan(0);
    expect(summary.net_invested).toBeGreaterThan(0);
    expect(summary.unconverted.count).toBe(0);
  });

  it('monthlyTimeline of a year answers quickly', () => {
    expect(unwrap(timed(() => reports.monthlyTimeline(YEAR))).points).toHaveLength(12);
  });

  it('history of all the years answers quickly', () => {
    expect(unwrap(timed(() => reports.history(ALL_YEARS), HISTORY_LIMIT_MS))).toHaveLength(11);
  });

  it('trends of all the years answers quickly', () => {
    expect(unwrap(timed(() => reports.trends(ALL_YEARS), HISTORY_LIMIT_MS)).rows).toHaveLength(7);
  });

  it('totals of a year answers quickly', () => {
    expect(timed(() => reports.totals(YEAR, 'EUR')).gross_income).toBeGreaterThan(0);
  });
});
