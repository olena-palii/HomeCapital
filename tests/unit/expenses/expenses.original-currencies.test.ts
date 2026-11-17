import { describe, it, expect } from 'vitest';
import { unwrap } from '../helpers';
import { newExpenseServices, categoryId } from './helpers';
import type { ExpenseServices } from './helpers';

function add(services: ExpenseServices, date: string, original_currency: string) {
  return unwrap(
    services.expenses.create({
      date,
      original_amount: 10,
      original_currency,
      category_id: categoryId(services, `Cat ${Math.random()}`),
    }),
  );
}

describe('ExpenseService.originalCurrencies', () => {
  it('returns the original currencies of every expense, of every year', () => {
    const services = newExpenseServices();
    add(services, '2024-05-01', 'CZK');
    add(services, '2026-03-10', 'GBP');
    expect([...services.expenses.originalCurrencies()].sort()).toEqual(['CZK', 'GBP']);
  });

  it('returns default currencies in default order, then the others A→Z', () => {
    const services = newExpenseServices();
    const [first, second] = services.currencies.defaultCodes();
    expect([first, second]).not.toContain('GBP');
    expect([first, second]).not.toContain('CZK');
    for (const code of ['GBP', second, 'CZK', first]) add(services, '2026-03-10', code);
    expect(services.expenses.originalCurrencies()).toEqual([first, second, 'CZK', 'GBP']);
  });

  it('returns each currency once', () => {
    const services = newExpenseServices();
    add(services, '2025-01-01', 'CZK');
    add(services, '2026-03-10', 'CZK');
    expect(services.expenses.originalCurrencies()).toEqual(['CZK']);
  });

  it('returns an empty list when there are no expenses', () => {
    expect(newExpenseServices().expenses.originalCurrencies()).toEqual([]);
  });
});
