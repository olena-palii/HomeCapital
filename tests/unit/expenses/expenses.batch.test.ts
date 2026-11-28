import { describe, it, expect } from 'vitest';
import { unwrap } from '../helpers';
import { newExpenseServices, categoryId, stored } from './helpers';
import type { ExpenseServices } from './helpers';

function addExpense(services: ExpenseServices, category_id: number, original_amount = 80) {
  return stored(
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

describe('ExpenseService.batchValues', () => {
  const NOTHING = {
    date: null,
    account_id: null,
    original_currency: null,
    category_id: null,
    mandatory: null,
    regular: null,
    subscription: null,
    description: null,
  };

  it('answers what the selected expenses share and null where they differ, for the fields batch update may change', () => {
    const services = newExpenseServices();
    const food = categoryId(services, 'Food');
    const rent = categoryId(services, 'Rent');
    const a = addExpense(services, food);
    const b = addExpense(services, rent, 20);
    unwrap(services.expenses.batchUpdate([a.id, b.id], { mandatory: true }));
    unwrap(services.expenses.update(a.id, { regular: true, description: 'Weekly' }));

    // No original amount: it is not changed in bulk.
    expect(unwrap(services.expenses.batchValues([a.id, b.id]))).toEqual({
      ...NOTHING,
      date: '2026-03-10',
      original_currency: 'EUR',
      mandatory: true,
      subscription: false,
    });
    expect(unwrap(services.expenses.batchValues([a.id]))).toEqual({
      date: '2026-03-10',
      account_id: null,
      original_currency: 'EUR',
      category_id: food,
      mandatory: true,
      regular: true,
      subscription: false,
      description: 'Weekly',
    });
  });

  it('a description empty on every selected expense answers null', () => {
    const services = newExpenseServices();
    const food = categoryId(services);
    const ids = [addExpense(services, food).id, addExpense(services, food).id];
    expect(unwrap(services.expenses.batchValues(ids))).toMatchObject({ category_id: food, description: null });
  });

  it('a selection by filter with unticked ids counts only the expenses it matches, and an empty one shares nothing', () => {
    const services = newExpenseServices();
    const food = categoryId(services, 'Food');
    const rent = categoryId(services, 'Rent');
    addExpense(services, food);
    const other = stored(
      services.expenses.create({ date: '2026-02-01', original_amount: 5, original_currency: 'USD', category_id: food }),
    );
    addExpense(services, rent);

    expect(unwrap(services.expenses.batchValues({ category_id: [food] }))).toMatchObject({
      date: null,
      original_currency: null,
      category_id: food,
    });
    expect(unwrap(services.expenses.batchValues({ category_id: [food], excludeIds: [other.id] }))).toMatchObject({
      date: '2026-03-10',
      original_currency: 'EUR',
      category_id: food,
    });
    expect(unwrap(services.expenses.batchValues([]))).toEqual(NOTHING);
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
