import { describe, it, expect } from 'vitest';
import { unwrap } from '../helpers';
import { newExpenseServices, categoryId } from './helpers';

describe('ExpenseService tracer bullet', () => {
  it('expense create stores a row with origin manual and returns it', () => {
    const services = newExpenseServices();
    const category_id = categoryId(services);
    const created = unwrap(
      services.expenses.create({
        date: '2026-03-10',
        original_amount: 80,
        original_currency: 'EUR',
        category_id,
        description: 'Lunch',
      }),
    );
    expect(services.expenses.get(created.id)).toMatchObject({
      date: '2026-03-10',
      original_amount: 80,
      original_currency: 'EUR',
      category_id,
      mandatory: false,
      regular: false,
      description: 'Lunch',
      origin: 'manual',
    });
  });

  it('expense list with currency UAH returns the row with amount converted from EUR by the stored rate', () => {
    const services = newExpenseServices();
    unwrap(services.rates.create({ date: '2026-03-10', from_currency: 'EUR', to_currency: 'UAH', rate: 45 }));
    const category_id = categoryId(services);
    unwrap(
      services.expenses.create({ date: '2026-03-10', original_amount: 80, original_currency: 'EUR', category_id }),
    );
    const page = services.expenses.list({ currency: 'UAH' });
    expect(page.total).toBe(1);
    expect(page.items[0]).toMatchObject({
      original_amount: 80,
      original_currency: 'EUR',
      currency: 'UAH',
      amount: 3600,
      rate_match: 'exact',
    });
  });
});
