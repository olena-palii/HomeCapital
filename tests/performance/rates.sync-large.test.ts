import { describe, it, expect } from 'vitest';
import { RATES_HISTORY_START } from '../../electron/config';
import { newExpenseServices } from '../unit/expenses/helpers';
import type { ExpenseServices } from '../unit/expenses/helpers';
import { FakeRatesClient, days } from '../unit/rates/helpers';

/** Today is 2031-01-01, so the history from 2021-01-01 to yesterday is 10 years. */
const NOW = new Date(2031, 0, 1, 12, 0, 0);
const HISTORY = days(RATES_HISTORY_START, '2030-12-31');
/** Added to the 4 migration defaults (EUR, USD, UAH, CZK): 10 default currencies, 90 directed pairs. */
const EXTRA_DEFAULTS = ['GBP', 'PLN', 'CHF', 'JPY', 'CAD', 'SEK'];
const PAIRS = 10 * 9;

function favorite(services: ExpenseServices, code: string): void {
  const currency = services.currencies.list({ search: code, size: 1000 }).items.find((c) => c.code === code)!;
  services.currencies.favorite(currency.id);
}

/** The in-memory client serves every rate instantly, so the duration is the app's own work without the download. */
describe('RateService.syncAll (10 currencies over 10 years)', () => {
  it('rate sync of 10 years for 90 pairs stores every rate and converts every expense within 10 seconds', async () => {
    const services = newExpenseServices(
      () => NOW,
      new FakeRatesClient((from, to) => (from === 'EUR' && to === 'UAH' ? 45 : 1)),
    );
    for (const code of EXTRA_DEFAULTS) favorite(services, code);
    services.expenses.import([
      ['date', 'original_amount', 'original_currency', 'category'],
      ...HISTORY.map((date) => [date, '10', 'EUR', 'Food']),
    ]);

    const start = performance.now();
    await services.rates.syncAll();
    const elapsed = performance.now() - start;

    expect(services.rates.list().total).toBe(HISTORY.length * PAIRS);
    const converted = services.expenses.list({ currency: 'UAH', size: HISTORY.length }).items;
    expect(converted).toHaveLength(HISTORY.length);
    expect(converted.every((r) => r.amount === 450 && r.rate_match === 'exact')).toBe(true);
    expect(elapsed).toBeLessThan(10_000);
  });
});
