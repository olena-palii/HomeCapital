import { describe, it, expect } from 'vitest';
import { UNKNOWN_CATEGORY_ID } from '@services';
import { unwrap } from '../helpers';
import { newExpenseServices, categoryId } from './helpers';
import type { ExpenseServices } from './helpers';

function addExpense(services: ExpenseServices, input: Record<string, unknown> = {}) {
  return unwrap(
    services.expenses.create({
      date: '2026-03-10',
      original_amount: 80,
      original_currency: 'EUR',
      category_id: categoryId(services, `Cat ${Math.random()}`),
      description: 'Lunch',
      ...input,
    }),
  );
}

describe('ExpenseService clearing optional fields', () => {
  it("update with description '' clears it", () => {
    const services = newExpenseServices();
    const a = addExpense(services);
    unwrap(services.expenses.update(a.id, { description: '' }));
    expect(services.expenses.get(a.id)?.description).toBeNull();
  });

  it('update with description null clears it', () => {
    const services = newExpenseServices();
    const a = addExpense(services);
    unwrap(services.expenses.update(a.id, { description: null }));
    expect(services.expenses.get(a.id)?.description).toBeNull();
  });

  it('batchUpdate without description leaves it unchanged', () => {
    const services = newExpenseServices();
    const a = addExpense(services);
    unwrap(services.expenses.batchUpdate([a.id], { mandatory: true }));
    expect(services.expenses.get(a.id)).toMatchObject({ mandatory: true, description: 'Lunch' });
  });

  it("batchUpdate with description '' clears it on every selected row", () => {
    const services = newExpenseServices();
    const a = addExpense(services);
    const b = addExpense(services);
    unwrap(services.expenses.batchUpdate([a.id, b.id], { description: '' }));
    expect(services.expenses.get(a.id)?.description).toBeNull();
    expect(services.expenses.get(b.id)?.description).toBeNull();
  });
});

describe('ExpenseService.create', () => {
  it('rejects a future date', () => {
    const services = newExpenseServices();
    const res = services.expenses.create({
      date: '2026-03-16',
      original_amount: 80,
      original_currency: 'EUR',
      category_id: categoryId(services),
    });
    expect(res).toEqual({
      ok: false,
      issues: [{ field: 'date', message: 'Date cannot be in the future: 2026-03-16' }],
    });
  });

  it('accepts original_amount 0 and returns it as 0', () => {
    const services = newExpenseServices();
    expect(addExpense(services, { original_amount: 0 })).toMatchObject({ original_amount: 0 });
  });

  it('rejects a negative original_amount', () => {
    const services = newExpenseServices();
    const res = services.expenses.create({
      date: '2026-03-10',
      original_amount: -5,
      original_currency: 'EUR',
      category_id: categoryId(services),
    });
    expect(res).toEqual({
      ok: false,
      issues: [{ field: 'original_amount', message: 'Original_amount must be 0 or greater' }],
    });
  });

  it('rejects an unknown original_currency', () => {
    const services = newExpenseServices();
    const res = services.expenses.create({
      date: '2026-03-10',
      original_amount: 80,
      original_currency: 'XYZ',
      category_id: categoryId(services),
    });
    expect(res).toEqual({ ok: false, issues: [{ field: 'original_currency', message: 'Unsupported currency: XYZ' }] });
  });

  it('rejects an unknown category_id with "Not found id=<id>"', () => {
    const services = newExpenseServices();
    const res = services.expenses.create({
      date: '2026-03-10',
      original_amount: 80,
      original_currency: 'EUR',
      category_id: 999,
    });
    expect(res).toEqual({ ok: false, issues: [{ field: 'category_id', message: 'Not found id=999' }] });
    expect(services.expenses.list({}).total).toBe(0);
  });

  it('accepts the Unknown category', () => {
    const services = newExpenseServices();
    expect(addExpense(services, { category_id: UNKNOWN_CATEGORY_ID })).toMatchObject({
      category_id: UNKNOWN_CATEGORY_ID,
      mandatory: false,
      regular: false,
    });
  });

  it('without category_id fails on category_id', () => {
    const services = newExpenseServices();
    const res = services.expenses.create({
      date: '2026-03-10',
      original_amount: 80,
      original_currency: 'EUR',
    });
    expect(res).toMatchObject({ ok: false, issues: [{ field: 'category_id' }] });
    expect(services.expenses.list({}).total).toBe(0);
  });

  it('without mandatory and regular takes them from the category', () => {
    const services = newExpenseServices();
    const rent = unwrap(services.categories.create({ name: 'Rent', mandatory: true, regular: true }));
    const e = unwrap(
      services.expenses.create({
        date: '2026-03-10',
        original_amount: 80,
        original_currency: 'EUR',
        category_id: rent.id,
      }),
    );
    expect(e).toMatchObject({ mandatory: true, regular: true });
  });

  it('with mandatory and regular keeps the given values', () => {
    const services = newExpenseServices();
    const rent = unwrap(services.categories.create({ name: 'Rent', mandatory: true, regular: true }));
    const e = unwrap(
      services.expenses.create({
        date: '2026-03-10',
        original_amount: 80,
        original_currency: 'EUR',
        category_id: rent.id,
        mandatory: false,
        regular: false,
      }),
    );
    expect(e).toMatchObject({ mandatory: false, regular: false });
  });
});

describe('ExpenseService.update', () => {
  it('changes any field and sets origin manual', () => {
    const services = newExpenseServices();
    const a = addExpense(services);
    const other = categoryId(services, 'Other');
    const patch = {
      date: '2026-03-01',
      original_amount: 12.5,
      original_currency: 'USD',
      category_id: other,
      mandatory: true,
      regular: true,
      description: 'Taxi',
    };
    expect(unwrap(services.expenses.update(a.id, patch))).toMatchObject({ ...patch, origin: 'manual' });
  });

  it('accepts the Unknown category', () => {
    const services = newExpenseServices();
    const a = addExpense(services);
    const res = unwrap(services.expenses.update(a.id, { category_id: UNKNOWN_CATEGORY_ID }));
    expect(res).toMatchObject({ category_id: UNKNOWN_CATEGORY_ID });
  });

  it('accepts original_amount 0', () => {
    const services = newExpenseServices();
    const a = addExpense(services);
    expect(unwrap(services.expenses.update(a.id, { original_amount: 0 }))).toMatchObject({ original_amount: 0 });
  });

  it("changing a category's mandatory does not change its existing expenses", () => {
    const services = newExpenseServices();
    const food = categoryId(services, 'Food');
    const e = addExpense(services, { category_id: food });
    unwrap(services.categories.update(food, { mandatory: true, regular: true }));
    expect(services.expenses.get(e.id)).toMatchObject({ mandatory: false, regular: false });
  });
});
