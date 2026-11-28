import { describe, it, expect } from 'vitest';
import type { DividendField } from '@services';
import { unwrap } from '../helpers';
import { newDividendServices, addDividend } from './helpers';

describe('DividendService without an income category', () => {
  it('a dividend has no category and no expected taxes: neither a stored nor a listed one carries them', () => {
    const services = newDividendServices();
    const added = addDividend(services, { category_id: 1 });
    expect(added).not.toHaveProperty('category_id');
    const [listed] = services.dividends.list().items;
    for (const key of ['category_id', 'category', 'category_color', 'tax_rate', 'expected_taxes'])
      expect(listed).not.toHaveProperty(key);
  });

  it('export has no category column, and a bulk update does not take one', () => {
    const services = newDividendServices();
    const dividend = addDividend(services);
    expect(services.dividends.export({}, ['date', 'category'] as DividendField[])).toMatchObject({ ok: false });
    expect(services.dividends.batchUpdate([dividend.id], { category_id: 1 } as never)).toMatchObject({ ok: false });
  });

  it('import does not read a category column: the file of an earlier version is imported, and no category is added', () => {
    const services = newDividendServices();
    const categories = services.incomeCategories.list().total;
    expect(services.dividends.describe().importFields.optional).not.toContain('category');
    const result = services.dividends.import([
      ['date', 'broker', 'stock', 'original_amount', 'original_currency', 'category', 'description'],
      ['2026-03-10', 'IBKR', 'AAPL', '10', 'EUR', 'Coupons', 'Q1'],
    ]);
    expect([result.imported, result.failed]).toEqual([1, 0]);
    expect(services.incomeCategories.list().total).toBe(categories);
    expect(services.dividends.list().items[0].description).toBe('Q1');
  });

  it('an income category is deleted whatever dividends there are, and has none among its related records', () => {
    const services = newDividendServices();
    const category = unwrap(services.incomeCategories.create({ name: 'Dividends' }));
    addDividend(services);
    expect(services.incomeCategories.relations(category.id)).toEqual([]);
    expect(services.incomeCategories.delete(category.id)).toMatchObject({ ok: true });
  });
});
