import { describe, it, expect } from 'vitest';
import { unwrap } from '../helpers';
import { newExpenseServices, categoryId } from './helpers';
import type { ExpenseServices } from './helpers';

function addExpense(services: ExpenseServices, category_id: number, original_amount = 80) {
  return unwrap(
    services.expenses.create({ date: '2026-03-10', original_amount, original_currency: 'EUR', category_id }),
  );
}

describe('ExpenseService.batchUpdate', () => {
  it('rejects original_amount with "Batch update is not supported for original_amount field"', () => {
    const services = newExpenseServices();
    const a = addExpense(services, categoryId(services));
    const res = services.expenses.batchUpdate([a.id], { original_amount: 10 });
    expect(res).toEqual({
      ok: false,
      issues: [{ field: 'original_amount', message: 'Batch update is not supported for original_amount field' }],
    });
    expect(services.expenses.get(a.id)?.original_amount).toBe(80);
  });

  it('moves expenses to another category', () => {
    const services = newExpenseServices();
    const food = categoryId(services, 'Food');
    const gifts = categoryId(services, 'Gifts');
    const a = addExpense(services, food);
    const b = addExpense(services, food);
    expect(unwrap(services.expenses.batchUpdate({ category_id: [food] }, { category_id: gifts }))).toEqual({
      updated: 2,
    });
    expect([a, b].map((e) => services.expenses.get(e.id)?.category_id)).toEqual([gifts, gifts]);
  });

  it('changes mandatory, regular, and description for the selection', () => {
    const services = newExpenseServices();
    const food = categoryId(services);
    const a = addExpense(services, food);
    const b = addExpense(services, food);
    const untouched = addExpense(services, food);
    unwrap(services.expenses.batchUpdate([a.id, b.id], { mandatory: true, regular: true, description: 'Weekly' }));
    for (const e of [a, b]) {
      expect(services.expenses.get(e.id)).toMatchObject({ mandatory: true, regular: true, description: 'Weekly' });
    }
    expect(services.expenses.get(untouched.id)).toMatchObject({ mandatory: false, regular: false, description: null });
  });
});

describe('ExpenseService.batchDelete', () => {
  it('deletes the selection', () => {
    const services = newExpenseServices();
    const food = categoryId(services);
    const a = addExpense(services, food);
    const b = addExpense(services, food);
    const keep = addExpense(services, food);
    expect(unwrap(services.expenses.batchDelete([a.id, b.id]))).toEqual({ deleted: 2, failed: 0, errors: [] });
    expect(services.expenses.list({}).items.map((e) => e.id)).toEqual([keep.id]);
  });
});
