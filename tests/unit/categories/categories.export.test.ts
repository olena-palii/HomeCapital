import { describe, it, expect } from 'vitest';
import { CategoryService } from '@services';
import { memoryDb, DrizzleRepository, categories } from '@db';
import type { CategoryField } from '@services';
import Papa from 'papaparse';
import { unwrap } from '../helpers';

function newService() {
  const db = memoryDb();
  return new CategoryService(new DrizzleRepository(db, categories));
}

describe('CategoryService.export — cell formatting', () => {
  const columns: CategoryField[] = ['id', 'name', 'type', 'color', 'mandatory', 'regular'];

  function exportOne() {
    const service = newService();
    const { id } = unwrap(
      service.create({ name: 'Groceries', mandatory: true, regular: false, type: 'expenses', color: '#2563eb' }),
    );
    return { id, cells: unwrap(service.export([id], columns))[1] };
  }

  it('stringifies id', () => {
    const { id, cells } = exportOne();
    expect(cells[0]).toBe(String(id));
  });

  it('passes name, type, color through as-is', () => {
    const { cells } = exportOne();
    expect(cells.slice(1, 4)).toEqual(['Groceries', 'expenses', '#2563eb']);
  });

  it('renders booleans as Yes / No', () => {
    const { cells } = exportOne();
    expect(cells.slice(4)).toEqual(['Yes', 'No']);
  });
});

function seedService(service: CategoryService) {
  unwrap(service.create({ name: 'Charlie', mandatory: false, regular: true, type: 'expenses' }));
  unwrap(service.create({ name: 'Alpha', mandatory: true, regular: false, type: 'taxes' }));
  unwrap(service.create({ name: 'Bravo', mandatory: false, regular: false, type: 'commissions' }));
  unwrap(service.create({ name: 'Delta', mandatory: true, regular: true, type: 'expenses' }));
}

describe('CategoryService.export — header and shape', () => {
  it('returns the caller columns as the first row, in caller order', () => {
    const service = newService();
    seedService(service);
    const result = unwrap(service.export({}, ['type', 'name', 'mandatory']));
    expect(result[0]).toEqual(['type', 'name', 'mandatory']);
  });

  it('emits data rows whose length matches the header', () => {
    const service = newService();
    seedService(service);
    const result = unwrap(service.export({}, ['name', 'type']));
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

  it('honors caller column order', () => {
    const service = newService();
    seedService(service);
    const a = unwrap(service.export({ sortBy: 'name' }, ['name', 'type']));
    const b = unwrap(service.export({ sortBy: 'name' }, ['type', 'name']));
    expect(a[1]).toEqual(['Alpha', 'taxes']);
    expect(b[1]).toEqual(['taxes', 'Alpha']);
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
    const result = unwrap(service.export({ mandatory: 'yes', regular: 'yes', type: ['expenses'] }, ['name']));
    expect(result.slice(1).map((r) => r[0])).toEqual(['Delta']);
  });

  it('ignores pagination (returns all matching rows)', () => {
    const service = newService();
    for (let i = 1; i <= 25; i++) {
      unwrap(service.create({ name: `Cat-${String(i).padStart(2, '0')}` }));
    }
    const result = unwrap(service.export({}, ['name']));
    expect(result).toHaveLength(26); // 1 header + 25 rows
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

describe('CategoryService.export — papaparse round-trip', () => {
  it('serializes via Papa.unparse and parses back to the same matrix', () => {
    const service = newService();
    seedService(service);
    const matrix = unwrap(service.export({ sortBy: 'name' }, ['name', 'type', 'mandatory']));
    const csv = Papa.unparse(matrix);
    expect(typeof csv).toBe('string');
    expect(csv.length).toBeGreaterThan(0);
    const parsed = Papa.parse<string[]>(csv, { header: false, skipEmptyLines: true });
    expect(parsed.errors).toEqual([]);
    expect(parsed.data).toEqual(matrix);
  });
});

describe('CategoryService.export — selection modes', () => {
  it('array mode: exports only the listed IDs, sorted by name ASC', () => {
    const service = newService();
    const a = unwrap(service.create({ name: 'Charlie' }));
    const b = unwrap(service.create({ name: 'Alpha' }));
    const c = unwrap(service.create({ name: 'Bravo' }));
    unwrap(service.create({ name: 'Delta' })); // not selected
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
    const expenses = service.list({ type: ['expenses'] }).items;
    const skip = expenses.find((c) => c.name === 'Charlie')!.id;
    const result = unwrap(service.export({ type: ['expenses'], excludeIds: [skip], sortBy: 'name' }, ['name']));
    expect(result.slice(1).map((r) => r[0])).toEqual(['Delta']);
  });

  it('filter mode with {}: exports every row', () => {
    const service = newService();
    seedService(service);
    const result = unwrap(service.export({}, ['name']));
    expect(result.slice(1).map((r) => r[0])).toEqual(['Alpha', 'Bravo', 'Charlie', 'Delta']);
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
    expect(service.export({}, ['name', 'type', 'name'])).toEqual({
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

describe('CategoryService.export — type', () => {
  it('writes the type commissions', () => {
    const service = newService();
    unwrap(service.create({ name: 'Bank', type: 'commissions' }));
    expect(unwrap(service.export({}, ['name', 'type']))).toEqual([
      ['name', 'type'],
      ['Bank', 'commissions'],
    ]);
  });
});
