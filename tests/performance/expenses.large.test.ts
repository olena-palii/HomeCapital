import { describe, it, expect, beforeAll } from 'vitest';
import { unwrap } from '../unit/helpers';
import { newExpenseServices } from '../unit/expenses/helpers';
import type { ExpenseServices } from '../unit/expenses/helpers';
import { days } from '../unit/rates/helpers';
import type { ExpenseField } from '@services';

const HEADER = ['date', 'original_amount', 'original_currency', 'category', 'description'];
const CURRENCIES = ['EUR', 'USD', 'UAH', 'CZK'];
const CATEGORIES = Array.from({ length: 20 }, (_, i) => `Category ${i + 1}`);
const PER_DAY = 5;
const DAYS = 11_000;

/** `PER_DAY` purchases a day for `DAYS` days ending before the test clock's today: 55,000 rows. */
function expenseRows(): string[][] {
  return days('1990-01-01', '2026-03-14')
    .slice(-DAYS)
    .flatMap((date, d) =>
      Array.from({ length: PER_DAY }, (_, i) => {
        const n = d * PER_DAY + i;
        const description = n % 2 === 0 ? `Purchase ${n % 50}` : `Кава з собою ${n % 50}`;
        return [date, String(1 + (n % 997) / 10), CURRENCIES[n % 4], CATEGORIES[n % 20], description];
      }),
    );
}

/** EUR rates against the other default currencies for every day the expenses cover. */
function loadRates(services: ExpenseServices): void {
  const rates = days('1990-01-01', '2026-03-14')
    .slice(-DAYS)
    .flatMap((date) => [
      [date, 'EUR', 'USD', '1.1'],
      [date, 'EUR', 'UAH', '45'],
      [date, 'EUR', 'CZK', '25'],
    ]);
  services.rates.import([['date', 'from_currency', 'to_currency', 'rate'], ...rates]);
}

/**
 * UAH total of the rows: EUR rows at 45, UAH rows as they are; USD and CZK rows have no rate to UAH, so they convert
 * through EUR (the inverse of the EUR rate, then 45).
 */
function uahSummary(rows: string[][]) {
  const amount = (currency: string) =>
    rows.filter((row) => row[2] === currency).reduce((sum, row) => sum + Number(row[1]), 0);
  const totalAmount = amount('EUR') * 45 + amount('UAH') + (amount('USD') / 1.1) * 45 + (amount('CZK') / 25) * 45;
  return { totalAmount, unconverted: 0 };
}

/** One 55,000-row dataset shared in order: the import test fills it, the next tests read it, one request per test so each reports its own duration. */
describe('ExpenseService on 55,000 rows', () => {
  const services = newExpenseServices();
  const rows = expenseRows();

  beforeAll(() => loadRates(services));

  it('expense import of 55,000 rows imports all of them', () => {
    expect(services.expenses.import([HEADER, ...rows])).toMatchObject({
      imported: 55_000,
      failed: 0,
      created: { category: 20 },
    });
  });

  it('expense list of 55,000 rows in the default order returns a page of 50 quickly', () => {
    const start = performance.now();
    const page = services.expenses.list({ currency: 'UAH', page: 3, size: 50 });
    const elapsed = performance.now() - start;
    expect(page.total).toBe(rows.length);
    expect(page.items).toHaveLength(50);
    expect(page.summary?.totalAmount).toBeCloseTo(uahSummary(rows).totalAmount, 2);
    expect(page.summary?.unconverted).toBe(uahSummary(rows).unconverted);
    expect(elapsed).toBeLessThan(500);
  });

  it('expense list of 55,000 rows sorted by description returns a page of 50 quickly', () => {
    const start = performance.now();
    const page = services.expenses.list({
      currency: 'UAH',
      sortBy: 'description',
      sortOrder: 'asc',
      page: 3,
      size: 50,
    });
    const elapsed = performance.now() - start;
    expect(page.total).toBe(rows.length);
    expect(page.items).toHaveLength(50);
    expect(elapsed).toBeLessThan(500);
  });

  it('expense list of 55,000 rows sorted by amount returns a page of 50 quickly', () => {
    const start = performance.now();
    const page = services.expenses.list({ currency: 'UAH', sortBy: 'amount', sortOrder: 'desc', page: 3, size: 50 });
    const elapsed = performance.now() - start;
    expect(page.total).toBe(rows.length);
    expect(page.items).toHaveLength(50);
    expect(page.summary?.totalAmount).toBeCloseTo(uahSummary(rows).totalAmount, 2);
    expect(page.summary?.unconverted).toBe(uahSummary(rows).unconverted);
    expect(elapsed).toBeLessThan(500);
  });

  it('expense export of 55,000 rows returns all of them in the currency', () => {
    const columns = ['date', 'category', 'original_amount', 'original_currency', 'amount', 'currency', 'description'];
    const start = performance.now();
    const table = unwrap(services.expenses.export({ currency: 'UAH' }, columns as ExpenseField[]));
    const elapsed = performance.now() - start;
    expect(table).toHaveLength(rows.length + 1);
    expect(table.slice(1).every((row) => row[5] === 'UAH')).toBe(true);
    expect(elapsed).toBeLessThan(1000);
  });

  it('expense import of the same 55,000 rows again reports all of them as duplicates', () => {
    expect(services.expenses.import([HEADER, ...rows])).toMatchObject({ imported: 0, duplicates: rows.length });
  });
});
