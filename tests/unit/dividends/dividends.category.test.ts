import { describe, it, expect } from 'vitest';
import type { DividendField } from '@services';
import { UNKNOWN_CATEGORY_ID } from '@services';
import { unwrap } from '../helpers';
import { newDividendServices, addDividend } from './helpers';

const HEADER = ['date', 'broker', 'stock', 'original_amount', 'original_currency', 'category'];

/** Services with the income category Dividends, 15% from 2021 and 19% from 2025. */
function setup() {
  const services = newDividendServices();
  const category = unwrap(services.incomeCategories.create({ name: 'Dividends', color: '#84d35e' }));
  unwrap(
    services.incomeCategories.setTaxes(category.id, [
      { year: 2021, tax_rate: 15 },
      { year: 2025, tax_rate: 19 },
    ]),
  );
  return { services, category };
}

describe('DividendService income category', () => {
  it('a dividend added without a category is of Unknown; one added with an income category keeps it', () => {
    const { services, category } = setup();
    expect(addDividend(services).category_id).toBe(UNKNOWN_CATEGORY_ID);
    expect(addDividend(services, { category_id: category.id }).category_id).toBe(category.id);
    expect(services.dividends.create({ date: '2026-03-10', category_id: 999 })).toMatchObject({ ok: false });
  });

  it('a listed dividend carries the name and the color of its category; a dividend of Unknown has no color', () => {
    const { services, category } = setup();
    const plain = addDividend(services);
    const named = addDividend(services, { category_id: category.id });
    const byId = new Map(services.dividends.list().items.map((row) => [row.id, row]));
    expect(byId.get(named.id)).toMatchObject({ category: 'Dividends', category_color: '#84d35e' });
    expect(byId.get(plain.id)).toMatchObject({ category: 'Unknown', category_color: null });
  });

  it('a listed dividend carries the tax rate of its category for the year of its date, and the taxes expected from it', () => {
    const { services, category } = setup();
    const add = (date: string, input: object = {}) =>
      addDividend(services, {
        date,
        original_amount: 200,
        original_currency: 'USD',
        category_id: category.id,
        ...input,
      }).id;
    const y2024 = add('2024-06-01');
    const y2025 = add('2025-06-01');
    const odd = add('2025-07-01', { original_amount: 33.33 });
    const plain = add('2025-08-01', { category_id: UNKNOWN_CATEGORY_ID });

    for (const options of [{ size: 10 }, { size: 10, currency: 'EUR' }]) {
      const byId = new Map(services.dividends.list(options).items.map((row) => [row.id, row]));
      expect(byId.get(y2024)).toMatchObject({ tax_rate: 15, expected_taxes: 30 });
      expect(byId.get(y2025)).toMatchObject({ tax_rate: 19, expected_taxes: 38 });
      // Rounded to 2 decimals.
      expect(byId.get(odd)).toMatchObject({ tax_rate: 19, expected_taxes: 6.33 });
      expect(byId.get(plain)).toMatchObject({ tax_rate: null, expected_taxes: null });
    }
  });

  it('the Categories filter keeps the dividends of the chosen categories', () => {
    const { services, category } = setup();
    const plain = addDividend(services);
    const named = addDividend(services, { category_id: category.id });
    const ids = (category_id: number[]) => services.dividends.list({ category_id }).items.map((row) => row.id);
    expect(ids([category.id])).toEqual([named.id]);
    expect(ids([UNKNOWN_CATEGORY_ID])).toEqual([plain.id]);
  });

  it('batch update sets the category of many dividends, and answers the category they share', () => {
    const { services, category } = setup();
    const a = addDividend(services);
    const b = addDividend(services, { stock: 'MSFT' });
    expect(unwrap(services.dividends.batchValues([a.id, b.id]))).toMatchObject({ category_id: UNKNOWN_CATEGORY_ID });
    expect(unwrap(services.dividends.batchUpdate([a.id, b.id], { category_id: category.id }))).toEqual({ updated: 2 });
    expect([a, b].map((row) => services.dividends.get(row.id)?.category_id)).toEqual([category.id, category.id]);
  });

  it('import reads the category by name, adds one that does not exist, and gives Unknown to a blank or missing one', () => {
    const { services, category } = setup();
    const result = services.dividends.import([
      HEADER,
      ['2026-03-10', 'IBKR', 'AAPL', '10', 'EUR', 'dividends'],
      ['2026-03-11', 'IBKR', 'AAPL', '10', 'EUR', 'Coupons'],
      ['2026-03-12', 'IBKR', 'AAPL', '10', 'EUR', ''],
    ]);
    expect([result.imported, result.failed, result.created]).toEqual([3, 0, { stock: 1, category: 1 }]);
    const coupons = services.incomeCategories.list({ search: 'Coupons' }).items[0];
    const categories = services.dividends
      .list({ sortBy: 'date', sortOrder: 'asc' })
      .items.map((row) => row.category_id);
    expect(categories).toEqual([category.id, coupons.id, UNKNOWN_CATEGORY_ID]);

    const without = services.dividends.import([HEADER.slice(0, 5), ['2026-03-13', 'IBKR', 'AAPL', '10', 'EUR']]);
    expect(without.imported).toBe(1);
    expect(services.dividends.list({ date_from: '2026-03-13' }).items[0].category_id).toBe(UNKNOWN_CATEGORY_ID);
  });

  it('export writes the name of the category, and import reads the file back', () => {
    const { services, category } = setup();
    addDividend(services, { category_id: category.id });
    const columns = ['date', 'broker', 'stock', 'original_amount', 'original_currency', 'category'];
    const file = unwrap(services.dividends.export({}, columns as DividendField[]));
    expect(file).toEqual([columns, ['2026-03-10', 'IBKR', 'AAPL', '10', 'EUR', 'Dividends']]);
    expect(services.dividends.describe().importFields.optional).toContain('category');
    // The same dividend again: the category is not what makes a dividend another payment.
    expect(services.dividends.import(file)).toMatchObject({ imported: 0, duplicates: 1 });
  });

  it('an income category with dividends is kept when deleted, and lists them among its related records', () => {
    const { services, category } = setup();
    addDividend(services, { category_id: category.id, original_currency: 'USD' });
    expect(services.incomeCategories.relations(category.id)).toEqual([
      { table: 'dividends', count: 1, currencies: ['USD'] },
    ]);
    expect(services.incomeCategories.delete(category.id)).toEqual({
      ok: false,
      issues: [
        {
          message:
            'Categories with related dividends cannot be deleted.\nPlease delete or reassign the dividends first.',
        },
      ],
    });
  });
});
