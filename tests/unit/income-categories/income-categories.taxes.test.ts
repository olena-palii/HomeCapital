import { describe, it, expect } from 'vitest';
import { UNKNOWN_CATEGORY_ID } from '@services';
import { unwrap } from '../helpers';
import { newServices } from './helpers';

/** Services with the category Salary. The clock of the tests is in 2026. */
function setup() {
  const { incomeCategories } = newServices();
  const salary = unwrap(incomeCategories.create({ name: 'Salary' }));
  return { incomeCategories, salary };
}

describe('IncomeCategoryService taxes', () => {
  it('a category has no taxes at first; setTaxes stores a rate per year and answers them by year', () => {
    const { incomeCategories, salary } = setup();
    expect(incomeCategories.taxes(salary.id)).toEqual([]);

    const stored = unwrap(
      incomeCategories.setTaxes(salary.id, [
        { year: 2025, tax_rate: 19.5 },
        { year: 2023, tax_rate: 0 },
        { year: '2024', tax_rate: 18 },
      ]),
    );

    const taxes = [
      { year: 2023, tax_rate: 0 },
      { year: 2024, tax_rate: 18 },
      { year: 2025, tax_rate: 19.5 },
    ];
    expect(stored).toEqual(taxes);
    expect(incomeCategories.taxes(salary.id)).toEqual(taxes);
  });

  it('setTaxes replaces the taxes of the category: a year left out is gone, and no taxes clears them', () => {
    const { incomeCategories, salary } = setup();
    const other = unwrap(incomeCategories.create({ name: 'Bonus' }));
    unwrap(incomeCategories.setTaxes(other.id, [{ year: 2024, tax_rate: 5 }]));
    unwrap(
      incomeCategories.setTaxes(salary.id, [
        { year: 2024, tax_rate: 18 },
        { year: 2025, tax_rate: 19.5 },
      ]),
    );

    unwrap(incomeCategories.setTaxes(salary.id, [{ year: 2025, tax_rate: 20 }]));
    expect(incomeCategories.taxes(salary.id)).toEqual([{ year: 2025, tax_rate: 20 }]);
    unwrap(incomeCategories.setTaxes(salary.id, []));
    expect(incomeCategories.taxes(salary.id)).toEqual([]);
    expect(incomeCategories.taxes(other.id)).toEqual([{ year: 2024, tax_rate: 5 }]);
  });

  it('setTaxes rejects a rate outside 0 to 100, a year outside 1999 to this year, a blank value, and a repeated year, and changes nothing', () => {
    const { incomeCategories, salary } = setup();
    unwrap(incomeCategories.setTaxes(salary.id, [{ year: 2024, tax_rate: 18 }]));
    const issuesOf = (taxes: { year: unknown; tax_rate: unknown }[]) => {
      const result = incomeCategories.setTaxes(salary.id, taxes);
      return result.ok ? [] : result.issues;
    };

    expect(issuesOf([{ year: 2025, tax_rate: 101 }])).toEqual([
      { field: 'taxes.0.tax_rate', message: 'Tax % must be from 0 to 100' },
    ]);
    expect(issuesOf([{ year: 2025, tax_rate: -1 }])).toMatchObject([{ field: 'taxes.0.tax_rate' }]);
    expect(issuesOf([{ year: 2025, tax_rate: '' }])).toEqual([
      { field: 'taxes.0.tax_rate', message: 'Tax % is required' },
    ]);
    expect(issuesOf([{ year: 1998, tax_rate: 5 }])).toEqual([
      { field: 'taxes.0.year', message: 'Year must be from 1999 to 2026' },
    ]);
    expect(issuesOf([{ year: 2027, tax_rate: 5 }])).toMatchObject([{ field: 'taxes.0.year' }]);
    expect(issuesOf([{ year: '', tax_rate: 5 }])).toEqual([{ field: 'taxes.0.year', message: 'Year is required' }]);
    expect(
      issuesOf([
        { year: 2025, tax_rate: 5 },
        { year: 2025, tax_rate: 6 },
      ]),
    ).toEqual([{ field: 'taxes.1.year', message: 'Duplicate year: 2025' }]);
    expect(incomeCategories.taxes(salary.id)).toEqual([{ year: 2024, tax_rate: 18 }]);
  });

  it('the built-in Unknown and a category that does not exist take no taxes', () => {
    const { incomeCategories } = setup();
    expect(incomeCategories.setTaxes(UNKNOWN_CATEGORY_ID, [{ year: 2025, tax_rate: 5 }])).toMatchObject({ ok: false });
    expect(incomeCategories.setTaxes(999, [{ year: 2025, tax_rate: 5 }])).toMatchObject({ ok: false });
    expect(incomeCategories.taxes(UNKNOWN_CATEGORY_ID)).toEqual([]);
  });

  it('a rate holds from its year until the next year that has one: 5% of 2021 and 6% of 2025', () => {
    const { incomeCategories, salary } = setup();
    unwrap(incomeCategories.create({ name: 'Gift' }));
    unwrap(
      incomeCategories.setTaxes(salary.id, [
        { year: 2021, tax_rate: 5 },
        { year: 2025, tax_rate: 6 },
      ]),
    );
    const rates = (year?: number) =>
      Object.fromEntries(incomeCategories.list({ year }).items.map((row) => [row.name, row.tax_rate]));

    expect(rates(2021)).toEqual({ Gift: null, Salary: 5 });
    expect(rates(2022)).toEqual({ Gift: null, Salary: 5 });
    // 2024 is closer to 2025, but the rate of 2025 starts in 2025.
    expect(rates(2024)).toEqual({ Gift: null, Salary: 5 });
    expect(rates(2025)).toEqual({ Gift: null, Salary: 6 });
    expect(rates(2026)).toEqual({ Gift: null, Salary: 6 });
    // Before the first year that has a rate: the rate of that first year.
    expect(rates(2020)).toEqual({ Gift: null, Salary: 5 });
    expect(rates(1999)).toEqual({ Gift: null, Salary: 5 });
    // Without a year: the latest rate.
    expect(rates()).toEqual({ Gift: null, Salary: 6 });
  });

  it('a category with taxes is deleted with them', () => {
    const { incomeCategories, salary } = setup();
    unwrap(incomeCategories.setTaxes(salary.id, [{ year: 2024, tax_rate: 18 }]));
    expect(incomeCategories.relations(salary.id)).toEqual([]);
    expect(unwrap(incomeCategories.batchDelete([salary.id]))).toMatchObject({ deleted: 1, errors: [] });
    const again = unwrap(incomeCategories.create({ name: 'Salary' }));
    expect(incomeCategories.taxes(again.id)).toEqual([]);
  });
});

describe('IncomeCategoryService import and export of taxes', () => {
  const HEADER = ['name', 'color', 'year', 'tax_rate'];

  it('import adds a category once and a rate for every row with a year and a tax rate', () => {
    const { incomeCategories } = newServices();
    const result = incomeCategories.import([
      HEADER,
      ['Salary', '#84d35e', '2024', '18'],
      ['Salary', '', '2025', '19.5'],
      ['Gift', '', '', ''],
    ]);
    expect([result.imported, result.updated, result.duplicates, result.failed]).toEqual([3, 0, 0, 0]);
    const byName = Object.fromEntries(incomeCategories.list().items.map((row) => [row.name, row]));
    expect(Object.keys(byName)).toEqual(['Gift', 'Salary']);
    expect(byName.Salary.color).toBe('#84d35e');
    expect(incomeCategories.taxes(byName.Salary.id)).toEqual([
      { year: 2024, tax_rate: 18 },
      { year: 2025, tax_rate: 19.5 },
    ]);
    expect(incomeCategories.taxes(byName.Gift.id)).toEqual([]);
  });

  it('a row of a stored category adds the rate of a new year, updates a changed rate, and is a duplicate when nothing is new', () => {
    const { incomeCategories, salary } = setup();
    unwrap(incomeCategories.setTaxes(salary.id, [{ year: 2024, tax_rate: 18 }]));
    const result = incomeCategories.import([
      HEADER,
      ['salary', '', '2025', '19.5'],
      ['Salary', '', '2024', '20'],
      ['Salary', '', '2025', '19.5'],
      ['Salary', '', '', ''],
    ]);
    expect([result.imported, result.updated, result.duplicates, result.failed]).toEqual([1, 1, 2, 0]);
    expect(result.duplicateRows).toEqual([HEADER, ['Salary', '', '2025', '19.5'], ['Salary', '', '', '']]);
    expect(incomeCategories.taxes(salary.id)).toEqual([
      { year: 2024, tax_rate: 20 },
      { year: 2025, tax_rate: 19.5 },
    ]);
  });

  it('a row with a year and no tax rate, a tax rate and no year, or a value out of range fails and adds nothing', () => {
    const { incomeCategories } = newServices();
    const result = incomeCategories.import([
      HEADER,
      ['Salary', '', '2025', ''],
      ['Bonus', '', '', '5'],
      ['Gift', '', '2025', '101'],
      ['Rent', '', '1998', '5'],
      ['Prize', '', '2025', '5'],
    ]);
    expect([result.imported, result.failed]).toEqual([1, 4]);
    expect(result.failedRows.map((row) => row[row.length - 1])).toEqual([
      'Error',
      'Tax % is required with a year',
      'Year is required with a tax rate',
      'Tax % must be from 0 to 100',
      'Year must be from 1999 to 2026',
    ]);
    expect(incomeCategories.list().items.map((row) => row.name)).toEqual(['Prize']);
  });

  it('import reads the tax rate in the number format of the file, and the columns by the names of the wizard', () => {
    const { incomeCategories } = newServices();
    const result = incomeCategories.import(
      [
        ['Name', 'Year', 'Tax %'],
        ['Salary', '2024', '18,5'],
        ['Salary', '2025', '19,25'],
      ],
      { columns: { Name: 'name', Year: 'year', 'Tax %': 'tax_rate' } },
    );
    expect([result.imported, result.failed]).toEqual([2, 0]);
    const salary = incomeCategories.list().items[0];
    expect(incomeCategories.taxes(salary.id)).toEqual([
      { year: 2024, tax_rate: 18.5 },
      { year: 2025, tax_rate: 19.25 },
    ]);
  });

  it('export writes a row per year of a category, and one row with no year for a category without taxes', () => {
    const { incomeCategories, salary } = setup();
    unwrap(incomeCategories.create({ name: 'Gift', color: '#000000' }));
    unwrap(
      incomeCategories.setTaxes(salary.id, [
        { year: 2025, tax_rate: 19.5 },
        { year: 2024, tax_rate: 18 },
      ]),
    );
    expect(unwrap(incomeCategories.export({}, ['name', 'color', 'year', 'tax_rate']))).toEqual([
      ['name', 'color', 'year', 'tax_rate'],
      ['Gift', '#000000', '', ''],
      ['Salary', salary.color, '2024', '18'],
      ['Salary', salary.color, '2025', '19.5'],
    ]);
    // Without the tax columns a category is one row.
    expect(unwrap(incomeCategories.export({}, ['name']))).toEqual([['name'], ['Gift'], ['Salary']]);
    const { importFields, exportColumns } = incomeCategories.describe();
    expect(importFields.optional).toEqual(expect.arrayContaining(['year', 'tax_rate']));
    expect(exportColumns).toEqual(expect.arrayContaining(['year', 'tax_rate']));
  });
});
