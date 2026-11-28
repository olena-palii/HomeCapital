import { describe, it, expect } from 'vitest';
import { UNKNOWN_CATEGORY_ID } from '@services';
import { unwrap } from '../helpers';
import { newExpenseServices, categoryId, stored } from './helpers';
import type { ExpenseServices } from './helpers';

function addExpense(services: ExpenseServices, input: Record<string, unknown> = {}) {
  return stored(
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
    stored(services.expenses.update(a.id, { description: '' }));
    expect(services.expenses.get(a.id)?.description).toBeNull();
  });

  it('update with description null clears it', () => {
    const services = newExpenseServices();
    const a = addExpense(services);
    stored(services.expenses.update(a.id, { description: null }));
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
  it('stores a row with origin manual and returns it', () => {
    const services = newExpenseServices();
    const category_id = categoryId(services);
    const created = stored(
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

  it('rejects a date before 1999-01-01 and accepts 1999-01-01', () => {
    const services = newExpenseServices();
    const category_id = categoryId(services);
    const expense = (date: string) => ({ date, original_amount: 80, original_currency: 'EUR', category_id });

    expect(services.expenses.create(expense('1998-12-31'))).toEqual({
      ok: false,
      issues: [{ field: 'date', message: 'Date cannot be before 1999-01-01' }],
    });
    expect(services.expenses.create(expense('1999-01-01')).ok).toBe(true);
  });

  it('accepts original_amount 0 and returns it as 0', () => {
    const services = newExpenseServices();
    expect(addExpense(services, { original_amount: 0 })).toMatchObject({ original_amount: 0 });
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
    const e = stored(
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
    const e = stored(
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
    expect(stored(services.expenses.update(a.id, patch))).toMatchObject({ ...patch, origin: 'manual' });
  });

  it('accepts the Unknown category', () => {
    const services = newExpenseServices();
    const a = addExpense(services);
    const res = stored(services.expenses.update(a.id, { category_id: UNKNOWN_CATEGORY_ID }));
    expect(res).toMatchObject({ category_id: UNKNOWN_CATEGORY_ID });
  });

  it('accepts original_amount 0', () => {
    const services = newExpenseServices();
    const a = addExpense(services);
    expect(stored(services.expenses.update(a.id, { original_amount: 0 }))).toMatchObject({ original_amount: 0 });
  });

  it("changing a category's mandatory does not change its existing expenses", () => {
    const services = newExpenseServices();
    const food = categoryId(services, 'Food');
    const e = addExpense(services, { category_id: food });
    unwrap(services.categories.update(food, { mandatory: true, regular: true }));
    expect(services.expenses.get(e.id)).toMatchObject({ mandatory: false, regular: false });
  });
});

describe('ExpenseService description length', () => {
  it('a description of 500 characters is saved; one of 501 fails with "Description must be 500 characters or less"', () => {
    const services = newExpenseServices();
    const input = {
      date: '2026-03-10',
      original_amount: 80,
      original_currency: 'EUR',
      category_id: categoryId(services),
    };

    const saved = services.expenses.create({ ...input, description: 'a'.repeat(500) });
    const failed = services.expenses.create({ ...input, description: 'a'.repeat(501) });

    expect(saved.ok).toBe(true);
    expect(failed).toEqual({
      ok: false,
      issues: [{ field: 'description', message: 'Description must be 500 characters or less' }],
    });
  });
});

describe('ExpenseService required fields', () => {
  it('create with an empty date, amount, currency, and category says each is required, by its name', () => {
    const services = newExpenseServices();

    const result = services.expenses.create({
      date: '',
      original_amount: null,
      original_currency: '',
      category_id: null,
    });

    expect(result).toEqual({
      ok: false,
      issues: [
        { field: 'date', message: 'Date is required' },
        { field: 'original_amount', message: 'Original amount is required' },
        { field: 'original_currency', message: 'Original currency is required' },
        { field: 'category_id', message: 'Category is required' },
      ],
    });
  });

  it('create with a date that is not text says its format, not that it is required', () => {
    const services = newExpenseServices();

    const result = services.expenses.create({
      date: 20250101,
      original_amount: 12.5,
      original_currency: 'EUR',
      category_id: 0,
    });

    expect(result).toEqual({
      ok: false,
      issues: [{ field: 'date', message: 'Invalid date: 20250101. Expected format: YYYY-MM-DD' }],
    });
  });

  it('create with a currency and a description that are not text answers with an issue for each', () => {
    const services = newExpenseServices();

    const result = services.expenses.create({
      date: '2025-01-01',
      original_amount: 12.5,
      original_currency: 978,
      category_id: 0,
      description: 5,
    });

    expect(result.ok).toBe(false);
    expect(result.ok ? [] : result.issues.map((issue) => issue.field)).toEqual(['original_currency', 'description']);
  });
});

describe('ExpenseService categories named after another table', () => {
  it('an expense of the category Taxes or Commissions stays an expense: added, updated, bulk updated, and imported', () => {
    const services = newExpenseServices();
    const taxes = categoryId(services, 'Taxes');
    const commissions = categoryId(services, 'Commissions');

    const added = unwrap(
      services.expenses.create({
        date: '2026-03-10',
        original_amount: 80,
        original_currency: 'EUR',
        category_id: taxes,
      }),
    );
    expect(added).toMatchObject({ category_id: taxes, original_amount: 80 });
    expect(unwrap(services.expenses.update(added.id, { category_id: commissions }))).toMatchObject({
      id: added.id,
      category_id: commissions,
    });
    expect(unwrap(services.expenses.batchUpdate([added.id], { category_id: taxes }))).toEqual({ updated: 1 });
    const result = services.expenses.import([
      ['date', 'original_amount', 'original_currency', 'category'],
      ['2026-03-11', '5', 'EUR', 'Taxes'],
      ['2026-03-12', '6', 'EUR', 'Commissions'],
    ]);
    expect(result).toMatchObject({ imported: 2, failed: 0 });
    expect(result).not.toHaveProperty('moved');

    expect(services.expenses.list().total).toBe(3);
    expect([services.taxes.list().total, services.commissions.list().total]).toEqual([0, 0]);
  });
});
