import { describe, it, expect } from 'vitest';
import { CategoryService } from '@services';
import { memoryDb, DrizzleRepository, categories } from '@db';
import type { CategoryField } from '@services';
import { unwrap } from '../helpers';

function newService() {
  const db = memoryDb();
  return new CategoryService(new DrizzleRepository(db, categories));
}

describe('CategoryService.export — cell formatting', () => {
  const columns: CategoryField[] = ['id', 'name', 'color', 'mandatory', 'regular'];

  function exportOne() {
    const service = newService();
    const { id } = unwrap(service.create({ name: 'Groceries', mandatory: true, regular: false, color: '#2563eb' }));
    return { id, cells: unwrap(service.export([id], columns))[1] };
  }

  it('stringifies id', () => {
    const { id, cells } = exportOne();
    expect(cells[0]).toBe(String(id));
  });

  it('passes name and color through as-is', () => {
    const { cells } = exportOne();
    expect(cells.slice(1, 3)).toEqual(['Groceries', '#2563eb']);
  });
});

function seedService(service: CategoryService) {
  unwrap(service.create({ name: 'Charlie', mandatory: false, regular: true }));
  unwrap(service.create({ name: 'Alpha', mandatory: true, regular: false }));
  unwrap(service.create({ name: 'Bravo', mandatory: false, regular: false }));
  unwrap(service.create({ name: 'Delta', mandatory: true, regular: true }));
}

describe('CategoryService.export — header and shape', () => {
  it('emits data rows whose length matches the header', () => {
    const service = newService();
    seedService(service);
    const result = unwrap(service.export({}, ['name', 'color']));
    expect(result.slice(1)).toHaveLength(4);
    for (const row of result.slice(1)) {
      expect(row).toHaveLength(2);
    }
  });

  it('returns only the header when no rows match', () => {
    const service = newService();
    seedService(service);
    const result = unwrap(service.export({ search: 'nothing-matches' }, ['name']));
    expect(result).toEqual([['name']]);
  });

  it('honors caller column order in the header and in the rows', () => {
    const service = newService();
    seedService(service);
    const a = unwrap(service.export({ sortBy: 'name' }, ['name', 'mandatory']));
    const b = unwrap(service.export({ sortBy: 'name' }, ['mandatory', 'name']));
    expect(a.slice(0, 2)).toEqual([
      ['name', 'mandatory'],
      ['Alpha', 'Yes'],
    ]);
    expect(b.slice(0, 2)).toEqual([
      ['mandatory', 'name'],
      ['Yes', 'Alpha'],
    ]);
  });

  it('supports a subset of columns', () => {
    const service = newService();
    seedService(service);
    const result = unwrap(service.export({ sortBy: 'name' }, ['name']));
    expect(result).toEqual([['name'], ['Alpha'], ['Bravo'], ['Charlie'], ['Delta']]);
  });
});

describe('CategoryService.export — filter and sort', () => {
  it('defaults to sort by name ascending', () => {
    const service = newService();
    seedService(service);
    const result = unwrap(service.export({}, ['name']));
    expect(result.slice(1).map((r) => r[0])).toEqual(['Alpha', 'Bravo', 'Charlie', 'Delta']);
  });

  it('applies sortBy + sortOrder', () => {
    const service = newService();
    seedService(service);
    const result = unwrap(service.export({ sortBy: 'name', sortOrder: 'desc' }, ['name']));
    expect(result.slice(1).map((r) => r[0])).toEqual(['Delta', 'Charlie', 'Bravo', 'Alpha']);
  });

  it('applies search (trim + case-insensitive)', () => {
    const service = newService();
    seedService(service);
    const result = unwrap(service.export({ search: '  AL  ' }, ['name']));
    expect(result.slice(1).map((r) => r[0])).toEqual(['Alpha']);
  });

  it('combines multiple filters (AND)', () => {
    const service = newService();
    seedService(service);
    const result = unwrap(service.export({ mandatory: 'yes', regular: 'yes' }, ['name']));
    expect(result.slice(1).map((r) => r[0])).toEqual(['Delta']);
  });

  it('ignores pagination (returns all matching rows)', () => {
    const service = newService();
    for (let i = 1; i <= 25; i++) {
      unwrap(service.create({ name: `Cat-${String(i).padStart(2, '0')}` }));
    }
    const result = unwrap(service.export({}, ['name']));
    const headerAndRows = 1 + 25;
    expect(result).toHaveLength(headerAndRows);
  });
});

describe('CategoryService.export — formatting', () => {
  it('formats booleans as Yes/No', () => {
    const service = newService();
    unwrap(service.create({ name: 'On', mandatory: true, regular: true }));
    unwrap(service.create({ name: 'Off', mandatory: false, regular: false }));
    const result = unwrap(service.export({ sortBy: 'name', sortOrder: 'asc' }, ['name', 'mandatory', 'regular']));
    expect(result.slice(1)).toEqual([
      ['Off', 'No', 'No'],
      ['On', 'Yes', 'Yes'],
    ]);
  });
});

describe('CategoryService.export — selection modes', () => {
  it('array mode: exports only the listed IDs, sorted by name ASC', () => {
    const service = newService();
    const a = unwrap(service.create({ name: 'Charlie' }));
    const b = unwrap(service.create({ name: 'Alpha' }));
    const c = unwrap(service.create({ name: 'Bravo' }));
    unwrap(service.create({ name: 'Not selected' }));
    const result = unwrap(service.export([a.id, b.id, c.id], ['name']));
    expect(result.slice(1).map((r) => r[0])).toEqual(['Alpha', 'Bravo', 'Charlie']);
  });

  it('array mode: exports the rows that exist when some IDs are missing', () => {
    const service = newService();
    const a = unwrap(service.create({ name: 'Alpha' }));
    const result = unwrap(service.export([a.id, 9999], ['name']));
    expect(result.slice(1).map((r) => r[0])).toEqual(['Alpha']);
  });

  it('array mode: returns header only when given an empty array', () => {
    const service = newService();
    unwrap(service.create({ name: 'Alpha' }));
    const result = unwrap(service.export([], ['name']));
    expect(result).toEqual([['name']]);
  });

  it('filter mode + excludeIds: exports matches minus exclusions', () => {
    const service = newService();
    seedService(service);
    const expenses = service.list({ regular: 'yes' }).items;
    const skip = expenses.find((c) => c.name === 'Charlie')!.id;
    const result = unwrap(service.export({ regular: 'yes', excludeIds: [skip], sortBy: 'name' }, ['name']));
    expect(result.slice(1).map((r) => r[0])).toEqual(['Delta']);
  });

  it('filter mode: treats { excludeIds: [] } the same as {}', () => {
    const service = newService();
    seedService(service);
    const result = unwrap(service.export({ excludeIds: [] }, ['name']));
    expect(result.slice(1).map((r) => r[0])).toEqual(['Alpha', 'Bravo', 'Charlie', 'Delta']);
  });
});

describe('CategoryService.export — columns', () => {
  it('rejects an empty column list', () => {
    const service = newService();
    service.create({ name: 'Food' });
    expect(service.export({}, [])).toEqual({ ok: false, issues: [{ message: 'Export columns are required' }] });
  });

  it('rejects a repeated column', () => {
    const service = newService();
    expect(service.export({}, ['name', 'color', 'name'])).toEqual({
      ok: false,
      issues: [{ message: 'Duplicate export column: name' }],
    });
  });

  it('rejects an unknown column', () => {
    const service = newService();
    expect(service.export({}, ['name', 'colour' as CategoryField])).toEqual({
      ok: false,
      issues: [{ message: 'Unknown export column: colour' }],
    });
  });
});

describe('CategoryService.export — icon', () => {
  it('a category is exported with its icon as stored', () => {
    const service = newService();
    const { id } = unwrap(service.create({ name: 'Groceries', icon: 'shopping-cart' }));
    expect(unwrap(service.export([id], ['name', 'icon']))).toEqual([
      ['name', 'icon'],
      ['Groceries', 'shopping-cart'],
    ]);
  });
});
