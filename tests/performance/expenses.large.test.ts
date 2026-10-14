import { describe, it, expect } from 'vitest';
import { newExpenseServices } from '../unit/expenses/helpers';
import type { ExpenseServices } from '../unit/expenses/helpers';
import { days } from '../unit/rates/helpers';

const HEADER = ['date', 'original_amount', 'original_currency', 'category', 'description'];
const CURRENCIES = ['EUR', 'USD', 'UAH', 'CZK'];
const CATEGORIES = Array.from({ length: 20 }, (_, i) => `Category ${i + 1}`);
const PER_DAY = 5;

/** Rows for every day of `years` years ending before the test clock's today, `PER_DAY` purchases a day. */
function expenseRows(years: number): string[][] {
  return days('1990-01-01', '2026-03-14')
    .slice(-years * 365)
    .flatMap((date, d) =>
      Array.from({ length: PER_DAY }, (_, i) => {
        const n = d * PER_DAY + i;
        return [date, String(1 + (n % 997) / 10), CURRENCIES[n % 4], CATEGORIES[n % 20], `Purchase ${n % 50}`];
      }),
    );
}

/** EUR rates against the other default currencies for every day the expenses cover. */
function loadRates(services: ExpenseServices, years: number): void {
  const rates = days('1990-01-01', '2026-03-14')
    .slice(-years * 365)
    .flatMap((date) => [
      [date, 'EUR', 'USD', '1.1'],
      [date, 'EUR', 'UAH', '45'],
      [date, 'EUR', 'CZK', '25'],
    ]);
  services.rates.import([['date', 'from_currency', 'to_currency', 'rate'], ...rates]);
}

describe('ExpenseService (large data)', () => {
  it('expense import of 10 years at 5 per day (about 18,250 rows) runs in one call', () => {
    const services = newExpenseServices();
    loadRates(services, 10);
    const rows = expenseRows(10);
    const result = services.expenses.import([HEADER, ...rows]);
    expect(result).toMatchObject({ imported: rows.length, failed: 0, created: { category: 20 } });
    expect(services.expenses.list({ currency: 'UAH' }).total).toBe(rows.length);
    expect(services.expenses.import([HEADER, ...rows])).toMatchObject({ imported: 0, duplicates: rows.length });
  });

  it('expense list of 30 years (about 55,000 rows) sorted by amount returns a page quickly', () => {
    const services = newExpenseServices();
    loadRates(services, 30);
    const rows = expenseRows(30);
    services.expenses.import([HEADER, ...rows]);
    const start = performance.now();
    const page = services.expenses.list({ currency: 'UAH', sortBy: 'amount', sortOrder: 'desc', page: 3, size: 50 });
    const elapsed = performance.now() - start;
    expect(page.total).toBe(rows.length);
    expect(page.items).toHaveLength(50);
    expect(elapsed).toBeLessThan(500);
  });
});
