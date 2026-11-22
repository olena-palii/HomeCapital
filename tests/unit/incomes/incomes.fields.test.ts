import { describe, it, expect } from 'vitest';
import { unwrap } from '../helpers';
import { newIncomeServices, incomeCategoryId } from './helpers';
import type { IncomeServices } from './helpers';

const input = { date: '2026-03-10', original_amount: 10, original_currency: 'EUR' };

describe('IncomeService category', () => {
  it('is required', () => {
    const services = newIncomeServices();

    const result = services.incomes.create({ ...input, category_id: null });

    expect(result).toEqual({ ok: false, issues: [{ field: 'category_id', message: 'Category is required' }] });
  });

  it('must exist', () => {
    const services = newIncomeServices();

    const result = services.incomes.create({ ...input, category_id: 999 });

    expect(result).toMatchObject({ ok: false, issues: [{ field: 'category_id' }] });
    expect(services.incomes.list({}).total).toBe(0);
  });
});

describe('IncomeService.import categories', () => {
  const HEADER = ['date', 'original_amount', 'original_currency', 'category'];

  it('creates the income category of an unknown name, and gives a blank one Unknown', () => {
    const services = newIncomeServices();

    const result = services.incomes.import([
      HEADER,
      ['2026-03-10', '100', 'EUR', 'Bonus'],
      ['2026-03-11', '200', 'EUR', ''],
    ]);

    expect(result).toMatchObject({ imported: 2, failed: 0 });
    const bonus = services.incomeCategories.list({ search: 'Bonus' }).items[0];
    expect(bonus.origin).toBe('imported');
    expect(services.incomes.list({}).items.map((i) => i.category_id)).toEqual([0, bonus.id]);
  });
});

function add(services: IncomeServices, fields: Record<string, unknown> = {}) {
  return unwrap(
    services.incomes.create({ ...input, category_id: incomeCategoryId(services, `Cat ${Math.random()}`), ...fields }),
  );
}

describe('IncomeService.list', () => {
  const ids = (page: { items: { id: number }[] }) => page.items.map((i) => i.id);

  it('search finds an income by date, original amount, and description, not by category', () => {
    const services = newIncomeServices();
    const byDate = add(services, { date: '2025-07-04' });
    const byAmount = add(services, { original_amount: 1234.5 });
    const byText = add(services, { description: 'Quarterly bonus' });
    add(services, { category_id: incomeCategoryId(services, 'Dividend') });

    expect(ids(services.incomes.list({ search: '2025-07' }))).toEqual([byDate.id]);
    expect(ids(services.incomes.list({ search: '1234.5' }))).toEqual([byAmount.id]);
    expect(ids(services.incomes.list({ search: 'bonus' }))).toEqual([byText.id]);
    expect(services.incomes.list({ search: 'Dividend' }).total).toBe(0);
  });

  it('the category_id filter limits incomes to the chosen ids', () => {
    const services = newIncomeServices();
    const salary = incomeCategoryId(services, 'Salary');
    const gifts = incomeCategoryId(services, 'Gifts');
    const a = add(services, { category_id: salary });
    add(services, { category_id: gifts });
    const c = add(services, { category_id: 0 });

    expect(ids(services.incomes.list({ category_id: [salary, 0] })).sort()).toEqual([a.id, c.id].sort());
  });
});

describe('IncomeService.batchUpdate', () => {
  it('changes date, original currency, category, and description', () => {
    const services = newIncomeServices();
    const a = add(services);
    const category_id = incomeCategoryId(services, 'Gifts');

    const res = services.incomes.batchUpdate([a.id], {
      date: '2026-03-01',
      original_currency: 'USD',
      category_id,
      description: 'Gift',
    });

    expect(unwrap(res)).toEqual({ updated: 1 });
    expect(services.incomes.get(a.id)).toMatchObject({
      date: '2026-03-01',
      original_currency: 'USD',
      category_id,
      description: 'Gift',
    });
  });

  it('does not change the original amount', () => {
    const services = newIncomeServices();
    const a = add(services);

    const res = services.incomes.batchUpdate([a.id], { original_amount: 5 });

    expect(res).toEqual({
      ok: false,
      issues: [{ field: 'original_amount', message: 'Batch update is not supported for original_amount field' }],
    });
    expect(services.incomes.get(a.id)?.original_amount).toBe(10);
  });
});

describe('IncomeService list colors', () => {
  it('adds the income category color next to its name; an income of Unknown has none', () => {
    const services = newIncomeServices();
    const salary = unwrap(services.incomeCategories.create({ name: 'Salary', color: '#16a34a' })).id;
    unwrap(
      services.incomes.create({
        date: '2026-03-11',
        original_amount: 5,
        original_currency: 'EUR',
        category_id: salary,
      }),
    );
    unwrap(
      services.incomes.create({ date: '2026-03-10', original_amount: 5, original_currency: 'EUR', category_id: 0 }),
    );
    expect(services.incomes.list({}).items.map((row) => row.category_color)).toEqual(['#16a34a', null]);
  });
});
