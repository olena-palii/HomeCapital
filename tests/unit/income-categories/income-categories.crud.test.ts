import { describe, it, expect } from 'vitest';
import { unwrap } from '../helpers';
import { newServices } from './helpers';

describe('IncomeCategoryService', () => {
  it('creates, lists A→Z, and exports income categories', () => {
    const { incomeCategories } = newServices();
    unwrap(incomeCategories.create({ name: 'Salary', color: '#00aa00' }));
    unwrap(incomeCategories.create({ name: 'Bonus' }));

    expect(incomeCategories.list().items.map(({ name, color }) => ({ name, color }))).toEqual([
      { name: 'Bonus', color: '#2563eb' },
      { name: 'Salary', color: '#00aa00' },
    ]);
    expect(unwrap(incomeCategories.export({}, ['name', 'color']))).toEqual([
      ['name', 'color'],
      ['Bonus', '#2563eb'],
      ['Salary', '#00aa00'],
    ]);
  });
});

describe('IncomeCategoryService — name', () => {
  it('requires a name of up to 100 characters, unique ignoring case', () => {
    const { incomeCategories } = newServices();
    expect(incomeCategories.create({ name: '' })).toMatchObject({
      ok: false,
      issues: [{ field: 'name', message: 'Name is required' }],
    });
    expect(incomeCategories.create({ name: 'a'.repeat(101) })).toMatchObject({
      ok: false,
      issues: [{ field: 'name', message: 'Name must be 100 characters or less' }],
    });
    unwrap(incomeCategories.create({ name: 'a'.repeat(100) }));
    unwrap(incomeCategories.create({ name: 'Salary' }));
    expect(incomeCategories.create({ name: ' salary ' })).toMatchObject({
      ok: false,
      issues: [{ message: 'Duplicate entry' }],
    });
  });
});

describe('IncomeCategoryService — Unknown', () => {
  it('Unknown is not listed, not matched by a filter or a selection, and cannot be updated or deleted', () => {
    const { incomeCategories } = newServices();
    const salary = unwrap(incomeCategories.create({ name: 'Salary' }));

    expect(incomeCategories.list({ search: 'unk' }).items).toEqual([]);
    expect(incomeCategories.list().items.map((c) => c.name)).toEqual(['Salary']);
    expect(unwrap(incomeCategories.export({}, ['name']))).toEqual([['name'], ['Salary']]);
    expect(unwrap(incomeCategories.batchUpdate({}, { color: '#ff0000' }))).toEqual({ updated: 1 });
    expect(unwrap(incomeCategories.batchUpdate([0, salary.id], { color: '#00ff00' }))).toEqual({ updated: 1 });
    expect(incomeCategories.update(0, { color: '#ff0000' })).toMatchObject({ ok: false });
    expect(incomeCategories.delete(0)).toMatchObject({ ok: false });
    expect(incomeCategories.get(0)).toMatchObject({ name: 'Unknown', color: '#d1d5db' });
  });

  it('no income category can take the name Unknown', () => {
    const { incomeCategories } = newServices();
    expect(incomeCategories.create({ name: 'unknown' })).toMatchObject({
      ok: false,
      issues: [{ field: 'name', message: 'Unknown is a built-in category name' }],
    });
    const salary = unwrap(incomeCategories.create({ name: 'Salary' }));
    expect(incomeCategories.update(salary.id, { name: 'Unknown' })).toMatchObject({
      ok: false,
      issues: [{ field: 'name' }],
    });
  });

  it('choices returns every income category by name, then Unknown', () => {
    const { incomeCategories } = newServices();
    for (const name of ['Salary', 'bonus', 'Gift 10', 'Gift 9']) unwrap(incomeCategories.create({ name }));
    expect(incomeCategories.choices().map((c) => c.name)).toEqual(['bonus', 'Gift 9', 'Gift 10', 'Salary', 'Unknown']);
  });
});

describe('IncomeCategoryService — import and batch update', () => {
  it('imports Name and Color; a name already stored is a duplicate', () => {
    const { incomeCategories } = newServices();
    unwrap(incomeCategories.create({ name: 'Salary' }));
    const result = incomeCategories.import([
      ['name', 'color'],
      ['Bonus', '#00AA00'],
      ['salary', ''],
    ]);
    expect(result).toMatchObject({ imported: 1, duplicates: 1, failed: 0 });
    expect(incomeCategories.list().items.map(({ name, color, origin }) => ({ name, color, origin }))).toEqual([
      { name: 'Bonus', color: '#00AA00', origin: 'imported' },
      { name: 'Salary', color: '#2563eb', origin: 'manual' },
    ]);
  });

  it('batch update changes the color of the selected income categories', () => {
    const { incomeCategories } = newServices();
    const a = unwrap(incomeCategories.create({ name: 'A' }));
    unwrap(incomeCategories.create({ name: 'B' }));
    expect(unwrap(incomeCategories.batchUpdate([a.id], { color: '#123456' }))).toEqual({ updated: 1 });
    expect(incomeCategories.list().items.map((c) => c.color)).toEqual(['#123456', '#2563eb']);
    expect(incomeCategories.batchUpdate([a.id], { name: 'C' })).toMatchObject({ ok: false });
  });
});
