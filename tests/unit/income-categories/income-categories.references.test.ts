import { describe, it, expect } from 'vitest';
import { createServices } from '@services';
import { DrizzleRepository, incomes, memoryDb } from '@db';
import { FakeRatesClient, NOW } from '../rates/helpers';
import { unwrap } from '../helpers';
import { newBalanceServices } from '../balances/helpers';

const IN_USE = 'Categories with related incomes cannot be deleted.\nPlease delete or reassign the incomes first.';

/** Services on one DB, with an income in each of these categories (the income service does not exist yet). */
function setup(used: string[], unused: string[]) {
  const db = memoryDb();
  const services = createServices(db, new FakeRatesClient(() => undefined), () => NOW);
  const ids = new Map<string, number>();
  for (const name of [...used, ...unused]) ids.set(name, unwrap(services.incomeCategories.create({ name })).id);
  new DrizzleRepository(db, incomes).insert(
    used.map((name) => ({
      date: '2026-03-10',
      original_amount: 100,
      original_currency: 'EUR',
      category_id: ids.get(name)!,
    })),
  );
  return { services, ids };
}

describe('IncomeCategoryService delete with related incomes', () => {
  it('delete fails with the in-use message and keeps the income category', () => {
    const { services, ids } = setup(['Salary'], []);
    const id = ids.get('Salary')!;
    expect(services.incomeCategories.delete(id)).toEqual({ ok: false, issues: [{ message: IN_USE }] });
    expect(services.incomeCategories.get(id)).not.toBeNull();
  });

  it('batchDelete deletes unused categories and reports the used ones by name', () => {
    const { services, ids } = setup(['Salary', 'Bonus'], ['Unused']);
    const res = unwrap(services.incomeCategories.batchDelete([...ids.values()]));
    expect(res.deleted).toBe(1);
    expect(res.failed).toBe(2);
    expect(res.errors.map((e) => [e.row.name, e.message])).toEqual([
      ['Salary', IN_USE],
      ['Bonus', IN_USE],
    ]);
    expect(services.incomeCategories.get(ids.get('Unused')!)).toBeNull();
  });
});

describe('IncomeCategoryService.relations', () => {
  it('the relations of an income category are its incomes with their original currencies', () => {
    const { services, ids } = setup(['Salary'], ['Unused']);
    expect(services.incomeCategories.relations(ids.get('Salary')!)).toEqual([
      { table: 'incomes', count: 1, currencies: ['EUR'] },
    ]);
    expect(services.incomeCategories.relations(ids.get('Unused')!)).toEqual([]);
  });

  it('a category a rule points at is not deleted, and the reason names rules', () => {
    const services = newBalanceServices();
    const category = unwrap(services.incomeCategories.create({ name: 'Salary' }));
    unwrap(
      services.rules.create({
        name: 'Salary rule',
        conditions: [{ field: 'description', operator: 'contains', values: ['x'] }],
        results: [{ action: 'create', table: 'incomes', income_category_id: category.id }],
      }),
    );

    expect(services.incomeCategories.delete(category.id)).toEqual({
      ok: false,
      issues: [
        { message: 'Categories with related rules cannot be deleted.\nPlease delete or reassign the rules first.' },
      ],
    });
    expect(services.incomeCategories.get(category.id)).not.toBeNull();
  });
});
