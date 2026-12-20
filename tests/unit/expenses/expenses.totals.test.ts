import { describe, it, expect } from 'vitest';
import { unwrap } from '../helpers';
import { newExpenseServices, categoryId } from './helpers';
import type { ExpenseServices } from './helpers';

const USD_30_WORTH_15_EUR = { original_amount: 30, original_currency: 'USD' };
const PLN_WITHOUT_A_RATE = 'PLN';
const CZK_WITHOUT_A_RATE_TO_EUR = 'CZK';

function add(services: ExpenseServices, input: Record<string, unknown> = {}) {
  return unwrap(
    services.expenses.create({
      date: '2026-03-10',
      original_amount: 10,
      original_currency: 'EUR',
      category_id: categoryId(services, `Cat ${Math.random()}`),
      ...input,
    }),
  );
}

function rate(services: ExpenseServices, date: string, from: string, to: string, value: number) {
  return unwrap(services.rates.create({ date, from_currency: from, to_currency: to, rate: value }));
}

describe('ExpenseService.list summary', () => {
  it('returns the sum of the converted amounts, the currency, and 0 unconverted in a default currency', () => {
    const services = newExpenseServices();
    rate(services, '2026-03-10', 'USD', 'EUR', 0.5);
    add(services, USD_30_WORTH_15_EUR);
    add(services, { original_amount: 20 });
    expect(services.expenses.list({ currency: 'EUR' }).summary).toEqual({
      totalAmount: 35,
      currency: 'EUR',
      unconverted: 0,
    });
  });

  it('counts a cross-rate amount in the total and only missing amounts as unconverted', () => {
    const services = newExpenseServices();
    rate(services, '2026-03-10', 'UAH', 'EUR', 0.5);
    rate(services, '2026-03-10', 'EUR', 'CZK', 4);
    const uahWorth20CzkThroughEur = { original_amount: 10, original_currency: 'UAH' };
    add(services, uahWorth20CzkThroughEur);
    add(services, { original_amount: 10, original_currency: PLN_WITHOUT_A_RATE });
    expect(services.expenses.list({ currency: 'CZK' }).summary).toEqual({
      totalAmount: 20,
      currency: 'CZK',
      unconverted: 1,
    });
  });

  it('covers every matching expense, not only the current page', () => {
    const services = newExpenseServices();
    for (let i = 1; i <= 5; i++) add(services, { date: `2026-03-0${i}` });
    const page = services.expenses.list({ currency: 'EUR', page: 2, size: 2 });
    expect(page.items).toHaveLength(2);
    expect(page.summary?.totalAmount).toBe(50);
  });

  it('follows the date range, the filters, and the search', () => {
    const services = newExpenseServices();
    const food = categoryId(services, 'Food');
    add(services, { original_amount: 1, date: '2026-03-05', category_id: food, description: 'Latte' });
    add(services, { original_amount: 2, date: '2026-02-01', category_id: food, description: 'Latte' });
    add(services, { original_amount: 4, date: '2026-03-05', description: 'Latte' });
    add(services, { original_amount: 8, date: '2026-03-05', category_id: food, description: 'Taxi' });
    const page = services.expenses.list({
      currency: 'EUR',
      date_from: '2026-03-01',
      category_id: [food],
      search: 'latte',
    });
    expect(page.summary).toEqual({ totalAmount: 1, currency: 'EUR', unconverted: 0 });
  });

  it('does not change with the sort', () => {
    const services = newExpenseServices();
    add(services, { original_amount: 1 });
    add(services, { original_amount: 2 });
    add(services, { original_amount: 1, original_currency: CZK_WITHOUT_A_RATE_TO_EUR });
    const byDate = services.expenses.list({ currency: 'EUR', size: 1 }).summary;
    const byAmount = services.expenses.list({ currency: 'EUR', size: 1, sortBy: 'amount', sortOrder: 'desc' }).summary;
    expect(byAmount).toEqual(byDate);
  });

  it('counts an expense converted with a nearest rate in the total', () => {
    const services = newExpenseServices();
    rate(services, '2026-03-01', 'USD', 'EUR', 0.5);
    add(services, USD_30_WORTH_15_EUR);
    expect(services.expenses.list({ currency: 'EUR' }).summary).toEqual({
      totalAmount: 15,
      currency: 'EUR',
      unconverted: 0,
    });
  });

  it('leaves an expense without a rate out of the total and counts it as unconverted', () => {
    const services = newExpenseServices();
    add(services, { original_amount: 20 });
    add(services, { original_amount: 1, original_currency: CZK_WITHOUT_A_RATE_TO_EUR });
    add(services, { original_amount: 2, original_currency: CZK_WITHOUT_A_RATE_TO_EUR });
    expect(services.expenses.list({ currency: 'EUR' }).summary).toEqual({
      totalAmount: 20,
      currency: 'EUR',
      unconverted: 2,
    });
  });

  it('is 0 with 0 unconverted when nothing matches', () => {
    const services = newExpenseServices();
    add(services, { description: 'Taxi' });
    expect(services.expenses.list({ currency: 'EUR', search: 'latte' }).summary).toEqual({
      totalAmount: 0,
      currency: 'EUR',
      unconverted: 0,
    });
  });

  it('is 0 with every matching expense unconverted in a currency that is not default', () => {
    const services = newExpenseServices();
    add(services, { description: 'Latte' });
    add(services, { description: 'Latte' });
    add(services, { description: 'Taxi' });
    expect(services.expenses.list({ currency: 'PLN', search: 'latte', size: 1 }).summary).toEqual({
      totalAmount: 0,
      currency: 'PLN',
      unconverted: 2,
    });
  });

  it('is not returned without a currency', () => {
    const services = newExpenseServices();
    add(services);
    expect(services.expenses.list({})).not.toHaveProperty('summary');
  });
});
