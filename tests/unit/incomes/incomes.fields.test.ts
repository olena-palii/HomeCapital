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

describe('IncomeService list colors and icons', () => {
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

  it('adds the income category icon next to its name', () => {
    const services = newIncomeServices();
    const salary = unwrap(services.incomeCategories.create({ name: 'Salary', icon: 'briefcase' })).id;
    unwrap(
      services.incomes.create({
        date: '2026-03-11',
        original_amount: 5,
        original_currency: 'EUR',
        category_id: salary,
      }),
    );
    expect(services.incomes.list({}).items.map((row) => row.category_icon)).toEqual(['briefcase']);
  });
});

describe('IncomeService expected taxes', () => {
  it('a listed income of a category with a tax rate carries the rate and the expected taxes in its original currency', () => {
    const services = newIncomeServices();
    const salary = unwrap(services.incomeCategories.create({ name: 'Salary' })).id;
    unwrap(services.incomeCategories.setTaxes(salary, [{ year: 2026, tax_rate: 6 }]));
    const gift = incomeCategoryId(services, 'Gift');
    const add = (v: object) => unwrap(services.incomes.create({ ...input, ...v }));
    const taxed = add({ category_id: salary, original_amount: 1600 });
    const odd = add({ category_id: salary, original_amount: 33.33, original_currency: 'UAH' });
    const free = add({ category_id: gift });

    for (const options of [{}, { currency: 'EUR' }]) {
      const byId = new Map(services.incomes.list(options).items.map((row) => [row.id, row]));
      expect(byId.get(taxed.id)).toMatchObject({ tax_rate: 6, expected_taxes: 96 });
      // Rounded to 2 decimals.
      expect(byId.get(odd.id)).toMatchObject({ tax_rate: 6, expected_taxes: 2 });
      expect(byId.get(free.id)).toMatchObject({ tax_rate: null, expected_taxes: null });
      expect(byId.get(taxed.id)).not.toHaveProperty('original_symbol');
    }
  });

  it('a tax rate of 0 gives expected taxes of 0, and a changed rate shows in the list at once', () => {
    const services = newIncomeServices();
    const salary = unwrap(services.incomeCategories.create({ name: 'Salary' })).id;
    unwrap(services.incomeCategories.setTaxes(salary, [{ year: 2026, tax_rate: 0 }]));
    const income = unwrap(services.incomes.create({ ...input, category_id: salary, original_amount: 200 }));
    const row = () => services.incomes.list().items.find((r) => r.id === income.id);
    expect(row()).toMatchObject({ tax_rate: 0, expected_taxes: 0 });
    unwrap(services.incomeCategories.setTaxes(salary, [{ year: 2026, tax_rate: 12.5 }]));
    expect(row()).toMatchObject({ tax_rate: 12.5, expected_taxes: 25 });
  });

  it('the taxes expected from a reversal are negative', () => {
    const services = newIncomeServices();
    const salary = unwrap(services.incomeCategories.create({ name: 'Salary' })).id;
    unwrap(services.incomeCategories.setTaxes(salary, [{ year: 2026, tax_rate: 6 }]));
    const back = unwrap(services.incomes.create({ ...input, category_id: salary, original_amount: -1600 }));
    expect(services.incomes.list().items.find((row) => row.id === back.id)).toMatchObject({
      tax_rate: 6,
      expected_taxes: -96,
    });
  });

  it('an income takes the rate of the year of its date, or else of the last year before it that has one: 5% of 2021 and 6% of 2025', () => {
    const services = newIncomeServices();
    const salary = unwrap(services.incomeCategories.create({ name: 'Salary' })).id;
    unwrap(
      services.incomeCategories.setTaxes(salary, [
        { year: 2021, tax_rate: 5 },
        { year: 2025, tax_rate: 6 },
      ]),
    );
    const add = (date: string) =>
      unwrap(services.incomes.create({ ...input, date, category_id: salary, original_amount: 100 })).id;
    const dates = ['2020-05-01', '2021-05-01', '2024-12-31', '2025-01-01', '2026-01-05'];
    const ids = dates.map(add);

    const rows = new Map(services.incomes.list({ size: 10 }).items.map((row) => [row.id, row]));
    // Until 2024 the rate of 2021, 2020 included, as no earlier year has one; from 2025 the rate of 2025.
    expect(ids.map((id) => rows.get(id)?.tax_rate)).toEqual([5, 5, 5, 6, 6]);
    expect(ids.map((id) => rows.get(id)?.expected_taxes)).toEqual([5, 5, 5, 6, 6]);
  });
});

describe('IncomeService passive', () => {
  it('an income created without passive takes the passive of its category', () => {
    const services = newIncomeServices();
    const interest = unwrap(services.incomeCategories.create({ name: 'Interest', passive: true })).id;
    const salary = incomeCategoryId(services, 'Salary');

    const passive = unwrap(services.incomes.create({ ...input, category_id: interest }));
    const active = unwrap(services.incomes.create({ ...input, category_id: salary }));

    expect(passive.passive).toBe(true);
    expect(active.passive).toBe(false);
  });

  it('an income created with passive keeps its own value, whatever its category has', () => {
    const services = newIncomeServices();
    const interest = unwrap(services.incomeCategories.create({ name: 'Interest', passive: true })).id;
    const salary = incomeCategoryId(services, 'Salary');

    const active = unwrap(services.incomes.create({ ...input, category_id: interest, passive: false }));
    const passive = unwrap(services.incomes.create({ ...input, category_id: salary, passive: true }));

    expect(active.passive).toBe(false);
    expect(passive.passive).toBe(true);
  });

  it('changing the passive of a category, or the category of an income, leaves stored incomes as they are', () => {
    const services = newIncomeServices();
    const interest = unwrap(services.incomeCategories.create({ name: 'Interest', passive: true })).id;
    const salary = incomeCategoryId(services, 'Salary');
    const kept = unwrap(services.incomes.create({ ...input, category_id: interest }));
    const moved = unwrap(services.incomes.create({ ...input, category_id: interest }));

    unwrap(services.incomeCategories.update(interest, { passive: false }));
    unwrap(services.incomes.update(moved.id, { category_id: salary }));

    expect(services.incomes.get(kept.id)?.passive).toBe(true);
    expect(services.incomes.get(moved.id)?.passive).toBe(true);
  });

  it('the passive filter limits incomes to passive ones, or to the others', () => {
    const services = newIncomeServices();
    const passive = add(services, { passive: true });
    const active = add(services, { passive: false });
    const ids = (filter: 'all' | 'yes' | 'no') => services.incomes.list({ passive: filter }).items.map((i) => i.id);

    expect(ids('yes')).toEqual([passive.id]);
    expect(ids('no')).toEqual([active.id]);
    expect(ids('all')).toEqual([active.id, passive.id]);
  });

  it("batch update sets passive on the selected incomes; setting only the category keeps each one's passive", () => {
    const services = newIncomeServices();
    const interest = unwrap(services.incomeCategories.create({ name: 'Interest', passive: true })).id;
    const passive = add(services, { passive: true });
    const active = add(services, { passive: false });
    const marked = add(services, { passive: false });

    unwrap(services.incomes.batchUpdate([passive.id, active.id], { category_id: interest }));
    unwrap(services.incomes.batchUpdate([marked.id], { passive: true }));

    expect(services.incomes.get(passive.id)?.passive).toBe(true);
    expect(services.incomes.get(active.id)?.passive).toBe(false);
    expect(services.incomes.get(marked.id)?.passive).toBe(true);
  });

  it('an import row with a blank or missing passive takes the passive of its category, and a filled one keeps its own', () => {
    const services = newIncomeServices();
    unwrap(services.incomeCategories.create({ name: 'Interest', passive: true }));
    incomeCategoryId(services, 'Salary');

    services.incomes.import([
      ['date', 'original_amount', 'original_currency', 'category', 'passive'],
      ['2026-03-01', '1', 'EUR', 'Interest', ''],
      ['2026-03-02', '2', 'EUR', 'Interest', 'no'],
      ['2026-03-03', '3', 'EUR', 'Salary', 'yes'],
    ]);
    services.incomes.import([
      ['date', 'original_amount', 'original_currency', 'category'],
      ['2026-03-04', '4', 'EUR', 'Interest'],
    ]);

    const byAmount = services.incomes.list({ sortBy: 'original_amount', sortOrder: 'asc' });
    expect(byAmount.items.map((i) => i.passive)).toEqual([true, false, true, true]);
  });
});
