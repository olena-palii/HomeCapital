import { describe, it, expect } from 'vitest';
import { CategoryService } from '@services';
import { memoryDb, DrizzleRepository, categories } from '@db';
import type { CategoryDto, CategoryField } from '@services';
import Papa from 'papaparse';
import { unwrap } from '../helpers';

const sampleRow: CategoryDto = {
  id: 7,
  name: 'Groceries',
  mandatory: true,
  regular: false,
  type: 'expenses',
  color: '#2563eb',
  created_at: 1718452800,
  updated_at: null,
  origin: 'manual',
};

class TestCategoryService extends CategoryService {
  public testFormatField(row: CategoryDto, key: CategoryField) {
    return this.formatField(row, key);
  }
}

function newService() {
  const db = memoryDb();
  return new TestCategoryService(new DrizzleRepository(db, categories));
}

describe('formatField', () => {
  it('stringifies id', () => {
    const service = newService();
    expect(service.testFormatField(sampleRow, 'id')).toBe('7');
  });

  it('passes name, type, color through as-is', () => {
    const service = newService();
    expect(service.testFormatField(sampleRow, 'name')).toBe('Groceries');
    expect(service.testFormatField(sampleRow, 'type')).toBe('expenses');
    expect(service.testFormatField(sampleRow, 'color')).toBe('#2563eb');
  });

  it('renders booleans as Yes / No', () => {
    const service = newService();
    expect(service.testFormatField(sampleRow, 'mandatory')).toBe('Yes');
    expect(service.testFormatField(sampleRow, 'regular')).toBe('No');
  });
});

function seedService(service: CategoryService) {
  unwrap(service.create({ name: 'Charlie', mandatory: false, regular: true, type: 'expenses' }));
  unwrap(service.create({ name: 'Alpha', mandatory: true, regular: false, type: 'taxes' }));
  unwrap(service.create({ name: 'Bravo', mandatory: false, regular: false, type: 'fees' }));
  unwrap(service.create({ name: 'Delta', mandatory: true, regular: true, type: 'expenses' }));
}

describe('CategoryService.export — header and shape', () => {
  it('returns the caller columns as the first row, in caller order', () => {
    const service = newService();
    seedService(service);
    const result = service.export({}, ['type', 'name', 'mandatory']);
    expect(result[0]).toEqual(['type', 'name', 'mandatory']);
  });

  it('emits data rows whose length matches the header', () => {
    const service = newService();
    seedService(service);
    const result = service.export({}, ['name', 'type']);
    expect(result.slice(1)).toHaveLength(4);
    for (const row of result.slice(1)) {
      expect(row).toHaveLength(2);
    }
  });

  it('returns only the header when no rows match', () => {
    const service = newService();
    seedService(service);
    const result = service.export({ search: 'nothing-matches' }, ['name']);
    expect(result).toEqual([['name']]);
  });

  it('honors caller column order', () => {
    const service = newService();
    seedService(service);
    const a = service.export({ sortBy: 'name' }, ['name', 'type']);
    const b = service.export({ sortBy: 'name' }, ['type', 'name']);
    expect(a[1]).toEqual(['Alpha', 'taxes']);
    expect(b[1]).toEqual(['taxes', 'Alpha']);
  });

  it('supports a subset of columns', () => {
    const service = newService();
    seedService(service);
    const result = service.export({ sortBy: 'name' }, ['name']);
    expect(result).toEqual([['name'], ['Alpha'], ['Bravo'], ['Charlie'], ['Delta']]);
  });
});

describe('CategoryService.export — filter and sort', () => {
  it('defaults to sort by name ascending', () => {
    const service = newService();
    seedService(service);
    const result = service.export({}, ['name']);
    expect(result.slice(1).map((r) => r[0])).toEqual(['Alpha', 'Bravo', 'Charlie', 'Delta']);
  });

  it('applies sortBy + sortOrder', () => {
    const service = newService();
    seedService(service);
    const result = service.export({ sortBy: 'name', sortOrder: 'desc' }, ['name']);
    expect(result.slice(1).map((r) => r[0])).toEqual(['Delta', 'Charlie', 'Bravo', 'Alpha']);
  });

  it('applies search (trim + case-insensitive)', () => {
    const service = newService();
    seedService(service);
    const result = service.export({ search: '  AL  ' }, ['name']);
    expect(result.slice(1).map((r) => r[0])).toEqual(['Alpha']);
  });

  it('combines multiple filters (AND)', () => {
    const service = newService();
    seedService(service);
    const result = service.export({ mandatory: 'yes', regular: 'yes', type: ['expenses'] }, ['name']);
    expect(result.slice(1).map((r) => r[0])).toEqual(['Delta']);
  });

  it('ignores pagination (returns all matching rows)', () => {
    const service = newService();
    for (let i = 1; i <= 25; i++) {
      unwrap(service.create({ name: `Cat-${String(i).padStart(2, '0')}` }));
    }
    const result = service.export({}, ['name']);
    expect(result).toHaveLength(26); // 1 header + 25 rows
  });
});

describe('CategoryService.export — formatting', () => {
  it('formats booleans as Yes/No', () => {
    const service = newService();
    unwrap(service.create({ name: 'On', mandatory: true, regular: true }));
    unwrap(service.create({ name: 'Off', mandatory: false, regular: false }));
    const result = service.export({ sortBy: 'name', sortOrder: 'asc' }, ['name', 'mandatory', 'regular']);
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
    const matrix = service.export({ sortBy: 'name' }, ['name', 'type', 'mandatory']);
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
    const result = service.export([a.id, b.id, c.id], ['name']);
    expect(result.slice(1).map((r) => r[0])).toEqual(['Alpha', 'Bravo', 'Charlie']);
  });

  it('array mode: exports the rows that exist when some IDs are missing', () => {
    const service = newService();
    const a = unwrap(service.create({ name: 'Alpha' }));
    const result = service.export([a.id, 9999], ['name']);
    expect(result.slice(1).map((r) => r[0])).toEqual(['Alpha']);
  });

  it('array mode: returns header only when given an empty array', () => {
    const service = newService();
    unwrap(service.create({ name: 'Alpha' }));
    const result = service.export([], ['name']);
    expect(result).toEqual([['name']]);
  });

  it('filter mode + excludeIds: exports matches minus exclusions', () => {
    const service = newService();
    seedService(service);
    const expenses = service.list({ type: ['expenses'] }).items;
    const skip = expenses.find((c) => c.name === 'Charlie')!.id;
    const result = service.export({ type: ['expenses'], excludeIds: [skip], sortBy: 'name' }, ['name']);
    expect(result.slice(1).map((r) => r[0])).toEqual(['Delta']);
  });

  it('filter mode with {}: exports every row', () => {
    const service = newService();
    seedService(service);
    const result = service.export({}, ['name']);
    expect(result.slice(1).map((r) => r[0])).toEqual(['Alpha', 'Bravo', 'Charlie', 'Delta']);
  });

  it('filter mode: treats { excludeIds: [] } the same as {}', () => {
    const service = newService();
    seedService(service);
    const result = service.export({ excludeIds: [] }, ['name']);
    expect(result.slice(1).map((r) => r[0])).toEqual(['Alpha', 'Bravo', 'Charlie', 'Delta']);
  });
});
