import { describe, it, expect, beforeAll } from 'vitest';
import { unwrap } from '../unit/helpers';
import { newExpenseServices } from '../unit/expenses/helpers';
import type { ExpenseServices } from '../unit/expenses/helpers';
import { days } from '../unit/rates/helpers';

const HEADER = ['date', 'original_amount', 'original_currency', 'category', 'mandatory', 'regular'];
const CURRENCIES = ['EUR', 'USD', 'UAH', 'CZK'];
const CATEGORIES = Array.from({ length: 20 }, (_, i) => `Category ${i + 1}`);
const PER_DAY = 5;
const DAYS = 11_000;
const LIMIT_MS = 200;

/** Every day the expenses cover: `DAYS` days ending before the test clock's today. */
const DATES = days('1990-01-01', '2026-03-14').slice(-DAYS);

/** `PER_DAY` purchases a day: 55,000 rows over about 30 years. */
function expenseRows(): string[][] {
  return DATES.flatMap((date, d) =>
    Array.from({ length: PER_DAY }, (_, i) => {
      const n = d * PER_DAY + i;
      return [
        date,
        String(1 + (n % 997) / 10),
        CURRENCIES[n % 4],
        CATEGORIES[n % 20],
        String(n % 2 === 0),
        String(n % 3 === 0),
      ];
    }),
  );
}

/** Runs a report and fails when it takes `LIMIT_MS` or longer. */
function timed<T>(run: () => T): T {
  const start = performance.now();
  const result = run();
  expect(performance.now() - start).toBeLessThan(LIMIT_MS);
  return result;
}

/** EUR rates against the other default currencies for every day the expenses cover. */
function loadRates(services: ExpenseServices): void {
  const rates = DATES.flatMap((date) => [
    [date, 'EUR', 'USD', '1.1'],
    [date, 'EUR', 'UAH', '45'],
    [date, 'EUR', 'CZK', '25'],
  ]);
  services.rates.import([['date', 'from_currency', 'to_currency', 'rate'], ...rates]);
}

/** One 55,000-row dataset shared in order: the import test fills it, the next tests read it, one report per test so each reports its own duration. */
describe('ExpenseReportService on 55,000 rows', () => {
  const services: ExpenseServices = newExpenseServices();
  const rows = expenseRows();

  beforeAll(() => loadRates(services));

  it('expense import of 55,000 rows imports all of them', () => {
    expect(services.expenses.import([HEADER, ...rows])).toMatchObject({ imported: 55_000, failed: 0 });
  });

  const YEAR = { from: '2025-01-01', to: '2025-12-31' };

  it('summary of a year returns quickly', () => {
    expect(timed(() => unwrap(services.reports.summary({ currency: 'EUR', ...YEAR }))).rows).toHaveLength(20);
  });

  it('monthlySummary of a year returns quickly', () => {
    expect(timed(() => unwrap(services.reports.monthlySummary({ currency: 'EUR', ...YEAR }))).period.months).toBe(12);
  });

  it('summary of all 30 years returns quickly', () => {
    const all = { from: '1990-01-01', to: '2026-12-31' };
    expect(timed(() => unwrap(services.reports.summary({ currency: 'EUR', ...all }))).rows).toHaveLength(20);
  });

  it('years returns quickly', () => {
    expect(timed(() => services.years.list()).length).toBeGreaterThanOrEqual(30);
  });

  it('history returns quickly', () => {
    expect(
      timed(() => unwrap(services.reports.history({ currency: 'EUR', from: 1990, to: 2026 }))).length,
    ).toBeGreaterThanOrEqual(30);
  });

  it('categoryHistory returns quickly', () => {
    expect(
      timed(() => unwrap(services.reports.categoryHistory({ currency: 'EUR', from: 1990, to: 2026 }))).categories,
    ).toHaveLength(20);
  });

  it('comparison of two years returns quickly', () => {
    const report = timed(() =>
      unwrap(
        services.reports.comparison({
          currency: 'EUR',
          first: { from: '2024-01-01', to: '2024-12-31' },
          second: YEAR,
        }),
      ),
    );
    expect(report.rows).toHaveLength(20);
  });
});
