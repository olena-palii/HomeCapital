import { describe, it, expect } from 'vitest';
import { unwrap } from '../helpers';
import { categoryId, newExpenseServices, stored } from './helpers';
import type { ExpenseServices } from './helpers';

function targetCategory(services: ExpenseServices, name: string, target: 'taxes' | 'commissions'): number {
  return unwrap(services.categories.create({ name, target })).id;
}

const HEADER = ['date', 'original_amount', 'original_currency', 'category', 'description'];

describe('ExpenseService in a category of another target', () => {
  it('creating an expense in Taxes stores a tax of type unknown and returns moved; no expense is stored', () => {
    const services = newExpenseServices();
    const taxes = targetCategory(services, 'Taxes', 'taxes');
    const result = unwrap(
      services.expenses.create({
        date: '2026-03-10',
        original_amount: 120,
        original_currency: 'UAH',
        category_id: taxes,
        description: 'Land tax',
      }),
    );
    const [tax] = services.taxes.list().items;
    expect(result).toEqual({ moved: { table: 'taxes', id: tax.id } });
    expect(tax).toMatchObject({
      date: '2026-03-10',
      original_amount: 120,
      original_currency: 'UAH',
      description: 'Land tax',
      type: 'unknown',
      country: null,
    });
    expect(services.expenses.list().total).toBe(0);
  });

  it('updating an expense to Commissions moves it: the expense is gone, the commission has its values', () => {
    const services = newExpenseServices();
    const food = categoryId(services, 'Food');
    const commissions = targetCategory(services, 'Commissions', 'commissions');
    const expense = stored(
      services.expenses.create({
        date: '2026-03-10',
        original_amount: 2.5,
        original_currency: 'USD',
        category_id: food,
        description: 'Card fee',
      }),
    );
    const result = unwrap(services.expenses.update(expense.id, { category_id: commissions }));
    const [commission] = services.commissions.list().items;
    expect(result).toEqual({ moved: { table: 'commissions', id: commission.id } });
    expect(commission).toMatchObject({
      date: '2026-03-10',
      original_amount: 2.5,
      original_currency: 'USD',
      description: 'Card fee',
      type: 'unknown',
      investment: false,
    });
    expect(services.expenses.get(expense.id)).toBeNull();
  });

  it('batch update to Taxes moves every selected expense and reports moved.taxes', () => {
    const services = newExpenseServices();
    const food = categoryId(services, 'Food');
    const taxes = targetCategory(services, 'Taxes', 'taxes');
    const ids = [10, 20, 30].map(
      (original_amount) =>
        stored(
          services.expenses.create({
            date: '2026-03-10',
            original_amount,
            original_currency: 'EUR',
            category_id: food,
          }),
        ).id,
    );
    const result = unwrap(services.expenses.batchUpdate(ids.slice(0, 2), { category_id: taxes }));
    expect(result).toEqual({ updated: 0, moved: { taxes: 2, commissions: 0 } });
    expect(
      services.taxes
        .list()
        .items.map((t) => t.original_amount)
        .sort(),
    ).toEqual([10, 20]);
    expect(services.expenses.list().items.map((e) => e.id)).toEqual([ids[2]]);
  });

  it('import puts rows of Taxes into taxes and the others into expenses, and reports both counts', () => {
    const services = newExpenseServices();
    targetCategory(services, 'Taxes', 'taxes');
    const result = services.expenses.import([
      HEADER,
      ['2026-03-10', '120', 'UAH', 'Taxes', 'Land tax'],
      ['2026-03-11', '80', 'EUR', 'Food', 'Lunch'],
      ['2026-03-12', '30', 'UAH', 'taxes', ''],
    ]);
    expect(result).toMatchObject({ imported: 3, duplicates: 0, failed: 0, moved: { taxes: 2, commissions: 0 } });
    expect(services.taxes.list().items.map((t) => [t.date, t.original_amount, t.description, t.origin])).toEqual([
      ['2026-03-12', 30, null, 'imported'],
      ['2026-03-10', 120, 'Land tax', 'imported'],
    ]);
    expect(services.expenses.list().items.map((e) => e.description)).toEqual(['Lunch']);
  });

  it('importing the same file twice adds no tax the second time; two identical rows with one stored adds one', () => {
    const services = newExpenseServices();
    targetCategory(services, 'Taxes', 'taxes');
    const file = [HEADER, ['2026-03-10', '120', 'UAH', 'Taxes', 'Land tax']];
    services.expenses.import(file);
    const again = services.expenses.import(file);
    expect(again).toMatchObject({ imported: 0, duplicates: 1, moved: { taxes: 0, commissions: 0 } });
    expect(again.duplicateRows).toEqual(file);
    const twice = services.expenses.import([...file, file[1]]);
    expect(twice).toMatchObject({ imported: 1, duplicates: 1, moved: { taxes: 1, commissions: 0 } });
    expect(services.taxes.list().total).toBe(2);
  });

  it('an expense marked as mandatory, regular, and a subscription moves to Taxes like any other', () => {
    const services = newExpenseServices();
    const food = categoryId(services, 'Food');
    const taxes = targetCategory(services, 'Taxes', 'taxes');
    const expense = stored(
      services.expenses.create({
        date: '2026-03-10',
        original_amount: 9.99,
        original_currency: 'USD',
        category_id: food,
        mandatory: true,
        regular: true,
        subscription: true,
        description: 'Yearly fee',
      }),
    );
    const moved = unwrap(services.expenses.update(expense.id, { category_id: taxes }));
    const [tax] = services.taxes.list().items;
    expect(moved).toEqual({ moved: { table: 'taxes', id: tax.id } });
    expect(tax).toMatchObject({
      date: '2026-03-10',
      original_amount: 9.99,
      original_currency: 'USD',
      description: 'Yearly fee',
      type: 'unknown',
      year: null,
    });
    expect(services.expenses.list().total).toBe(0);
    // An import row with the flags moves too.
    const result = services.expenses.import([
      ['date', 'original_amount', 'original_currency', 'category', 'subscription', 'description'],
      ['2026-03-01', '5', 'USD', 'Taxes', 'yes', 'Monthly fee'],
    ]);
    expect(result).toMatchObject({ imported: 1, failed: 0, moved: { taxes: 1, commissions: 0 } });
    expect(services.taxes.list().total).toBe(2);
  });

  it('a batch update to Taxes with a field that cannot be changed in bulk is rejected, and nothing moves', () => {
    const services = newExpenseServices();
    const food = categoryId(services, 'Food');
    const taxes = targetCategory(services, 'Taxes', 'taxes');
    const expense = stored(
      services.expenses.create({
        date: '2026-03-10',
        original_amount: 80,
        original_currency: 'EUR',
        category_id: food,
      }),
    );
    expect(services.expenses.batchUpdate([expense.id], { category_id: taxes, original_amount: 5 })).toEqual({
      ok: false,
      issues: [{ field: 'original_amount', message: 'Batch update is not supported for original_amount field' }],
    });
    expect(services.taxes.list().total).toBe(0);
    expect(services.expenses.get(expense.id)).toMatchObject({ original_amount: 80, category_id: food });
  });

  it('a batch update to Taxes with an invalid value is rejected even when no expense is selected', () => {
    const services = newExpenseServices();
    const taxes = targetCategory(services, 'Taxes', 'taxes');
    const result = services.expenses.batchUpdate([], { category_id: taxes, date: '2026-02-30' });
    expect(result).toMatchObject({ ok: false, issues: [{ field: 'date' }] });
    const unsupported = services.expenses.batchUpdate([], { category_id: taxes, original_currency: 'XXX' });
    expect(unsupported).toMatchObject({ ok: false, issues: [{ field: 'original_currency' }] });
    expect(unwrap(services.expenses.batchUpdate([], { category_id: taxes }))).toEqual({
      updated: 0,
      moved: { taxes: 0, commissions: 0 },
    });
  });
});
