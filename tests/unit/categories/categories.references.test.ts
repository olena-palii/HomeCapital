import { describe, it, expect } from 'vitest';
import { unwrap } from '../helpers';
import { newBalanceServices } from '../balances/helpers';
import { newExpenseServices, categoryId, stored } from '../expenses/helpers';
import type { ExpenseServices } from '../expenses/helpers';

const IN_USE = 'Categories with related expenses cannot be deleted.\nPlease delete or reassign the expenses first.';

function addExpense(services: ExpenseServices, category_id: number) {
  return stored(
    services.expenses.create({ date: '2026-03-10', original_amount: 80, original_currency: 'EUR', category_id }),
  );
}

describe('CategoryService delete with related expenses', () => {
  it('delete fails with the in-use message and keeps the category', () => {
    const services = newExpenseServices();
    const id = categoryId(services, 'Gifts');
    addExpense(services, id);
    expect(services.categories.delete(id)).toEqual({ ok: false, issues: [{ message: IN_USE }] });
    expect(services.categories.get(id)).not.toBeNull();
  });

  it('batchDelete deletes unused categories and reports the used ones in errors with their rows', () => {
    const services = newExpenseServices();
    const gifts = categoryId(services, 'Gifts');
    const clothing = categoryId(services, 'Clothing');
    const unused = categoryId(services, 'Unused');
    addExpense(services, gifts);
    addExpense(services, clothing);
    const res = unwrap(services.categories.batchDelete([gifts, clothing, unused]));
    expect(res.deleted).toBe(1);
    expect(res.failed).toBe(2);
    expect(res.errors.map((e) => [e.row.name, e.message])).toEqual([
      ['Gifts', IN_USE],
      ['Clothing', IN_USE],
    ]);
    expect(services.categories.get(unused)).toBeNull();
    expect(services.categories.get(gifts)).not.toBeNull();
  });

  it('batchDelete returns failed 0 and empty errors when nothing is referenced', () => {
    const services = newExpenseServices();
    const a = categoryId(services, 'A');
    const b = categoryId(services, 'B');
    expect(unwrap(services.categories.batchDelete([a, b]))).toEqual({ deleted: 2, failed: 0, errors: [] });
  });
});

describe('ExpenseService.delete', () => {
  it('removes its converted rows', () => {
    const services = newExpenseServices();
    unwrap(services.rates.create({ date: '2026-03-10', from_currency: 'EUR', to_currency: 'UAH', rate: 45 }));
    const e = addExpense(services, categoryId(services));
    unwrap(services.expenses.delete(e.id));
    expect(services.expenses.list({ currency: 'UAH' }).total).toBe(0);
    expect(services.expenses.list({ currency: 'EUR' }).total).toBe(0);
  });

  it('a category a rule points at is not deleted, and the reason names rules', () => {
    const services = newBalanceServices();
    const category = unwrap(services.categories.create({ name: 'Groceries' }));
    unwrap(
      services.rules.create({
        name: 'Groceries rule',
        conditions: [{ field: 'description', operator: 'contains', values: ['x'] }],
        results: [{ action: 'create', table: 'expenses', category_id: category.id }],
      }),
    );

    expect(services.categories.delete(category.id)).toEqual({
      ok: false,
      issues: [
        { message: 'Categories with related rules cannot be deleted.\nPlease delete or reassign the rules first.' },
      ],
    });
    expect(services.categories.get(category.id)).not.toBeNull();
  });
});

describe('CategoryService.relations', () => {
  it('the relations of a category are its expenses with their original currencies', () => {
    const services = newExpenseServices();
    const gifts = categoryId(services, 'Gifts');
    addExpense(services, gifts);
    addExpense(services, gifts);
    expect(services.categories.relations(gifts)).toEqual([{ table: 'expenses', count: 2, currencies: ['EUR'] }]);
    expect(services.categories.relations(categoryId(services, 'Unused'))).toEqual([]);
  });
  it('a category that is the result of Vacations, or one of its categories, is not deleted, and the reason names rules', () => {
    const services = newBalanceServices();
    const result = unwrap(services.categories.create({ name: 'Vacation' }));
    const chosen = unwrap(services.categories.create({ name: 'Groceries' }));
    const vacations = services.rules.list({ kind: ['builtin'] }).items.find((rule) => rule.kind === 'vacation');
    unwrap(services.rules.update(vacations?.id ?? 0, { category_id: result.id, category_ids: [chosen.id] }));
    const refused = {
      ok: false,
      issues: [
        { message: 'Categories with related rules cannot be deleted.\nPlease delete or reassign the rules first.' },
      ],
    };

    expect(services.categories.delete(result.id)).toEqual(refused);
    expect(services.categories.delete(chosen.id)).toEqual(refused);
    expect(services.categories.choices().map((category) => category.name)).toEqual(
      expect.arrayContaining(['Vacation', 'Groceries']),
    );
  });
});
