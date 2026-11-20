import { describe, it, expect, beforeEach } from 'vitest';
import { CategoryService } from '@services';
import { memoryDb, DrizzleRepository, categories } from '@db';
import type { CategoryField } from '@services';
import { unwrap } from '../helpers';

class TestCategoryService extends CategoryService {
  public testToRepoSort(sortBy?: CategoryField, sortOrder?: 'asc' | 'desc') {
    return this.toRepoSort(sortBy, sortOrder);
  }
}

function seed(service: CategoryService) {
  unwrap(service.create({ name: 'Charlie', color: '#808080', mandatory: false, regular: true, type: 'expenses' }));
  unwrap(service.create({ name: 'Alpha', color: '#808080', mandatory: true, regular: false, type: 'taxes' }));
  unwrap(service.create({ name: 'Bravo', color: '#808080', mandatory: false, regular: false, type: 'commissions' }));
  unwrap(service.create({ name: 'Delta', color: '#808080', mandatory: true, regular: true, type: 'expenses' }));
}

describe('CategoryService.list — defaults', () => {
  let service: CategoryService;
  beforeEach(() => {
    service = new CategoryService(new DrizzleRepository(memoryDb(), categories));
    seed(service);
  });

  it('returns all rows sorted by name ascending by default', () => {
    const result = service.list();
    expect(result.items.map((c) => c.name)).toEqual(['Alpha', 'Bravo', 'Charlie', 'Delta']);
    expect(result.total).toBe(4);
    expect(result.totalPages).toBe(1);
    expect(result.page).toBe(1);
    expect(result.size).toBe(20);
  });

  it('returns an empty list with totals=0 when table is empty', () => {
    const empty = new CategoryService(new DrizzleRepository(memoryDb(), categories));
    const result = empty.list();
    expect(result.items).toEqual([]);
    expect(result.total).toBe(0);
    expect(result.totalPages).toBe(0);
  });
});

describe('CategoryService.list — sorting', () => {
  let service: CategoryService;
  beforeEach(() => {
    service = new CategoryService(new DrizzleRepository(memoryDb(), categories));
    seed(service);
  });

  it('sorts by name descending', () => {
    const result = service.list({ sortBy: 'name', sortOrder: 'desc' });
    expect(result.items.map((c) => c.name)).toEqual(['Delta', 'Charlie', 'Bravo', 'Alpha']);
  });

  it('sorts by mandatory ascending (false=0 first), then name', () => {
    const result = service.list({ sortBy: 'mandatory' });
    const names = result.items.map((c) => c.name);
    expect(names.slice(0, 2)).toEqual(['Bravo', 'Charlie']);
    expect(names.slice(2)).toEqual(['Alpha', 'Delta']);
  });

  it('sorts by regular descending (true=1 first), then name', () => {
    const result = service.list({ sortBy: 'regular', sortOrder: 'desc' });
    const names = result.items.map((c) => c.name);
    expect(names.slice(0, 2)).toEqual(['Charlie', 'Delta']);
    expect(names.slice(2)).toEqual(['Alpha', 'Bravo']);
  });

  it('sorts by type ascending, then name', () => {
    const result = service.list({ sortBy: 'type' });
    expect(result.items.map((c) => c.name)).toEqual([
      'Bravo', // commissions
      'Charlie', // expenses
      'Delta', // expenses
      'Alpha', // taxes
    ]);
  });
});

describe('CategoryService.list — sort chain', () => {
  let service: TestCategoryService;
  beforeEach(() => {
    service = new TestCategoryService(new DrizzleRepository(memoryDb(), categories));
  });

  it('uses [name asc, type asc] when no sort is provided', () => {
    expect(service.testToRepoSort()).toEqual([
      { column: 'name', order: 'asc', alphanumeric: true },
      { column: 'type', order: 'asc' },
    ]);
  });

  it('prepends a non-default column to the full default chain', () => {
    expect(service.testToRepoSort('mandatory', 'asc')).toEqual([
      { column: 'mandatory', order: 'asc' },
      { column: 'name', order: 'asc', alphanumeric: true },
      { column: 'type', order: 'asc' },
    ]);
  });

  it('keeps the user-picked direction and applies the rest of the defaults as tie-breakers when picking a default column', () => {
    expect(service.testToRepoSort('name', 'desc')).toEqual([
      { column: 'name', order: 'desc', alphanumeric: true },
      { column: 'type', order: 'asc' },
    ]);
    expect(service.testToRepoSort('type', 'desc')).toEqual([
      { column: 'type', order: 'desc' },
      { column: 'name', order: 'asc', alphanumeric: true },
    ]);
  });

  it('defaults sortOrder to asc when only sortBy is given', () => {
    expect(service.testToRepoSort('regular')).toEqual([
      { column: 'regular', order: 'asc' },
      { column: 'name', order: 'asc', alphanumeric: true },
      { column: 'type', order: 'asc' },
    ]);
  });
});

describe('CategoryService.list — filtering', () => {
  let service: CategoryService;
  beforeEach(() => {
    service = new CategoryService(new DrizzleRepository(memoryDb(), categories));
    seed(service);
  });

  it('filters mandatory=yes', () => {
    const result = service.list({ mandatory: 'yes' });
    expect(result.items.map((c) => c.name)).toEqual(['Alpha', 'Delta']);
    expect(result.total).toBe(2);
  });

  it('filters mandatory=no', () => {
    const result = service.list({ mandatory: 'no' });
    expect(result.items.map((c) => c.name)).toEqual(['Bravo', 'Charlie']);
  });

  it('filters regular=yes', () => {
    const result = service.list({ regular: 'yes' });
    expect(result.items.map((c) => c.name)).toEqual(['Charlie', 'Delta']);
  });

  it('filters by type=expenses', () => {
    const result = service.list({ type: ['expenses'] });
    expect(result.items.map((c) => c.name)).toEqual(['Charlie', 'Delta']);
  });

  it('filters by several types at once', () => {
    const result = service.list({ type: ['expenses', 'taxes'] });
    expect(result.items.map((c) => c.name)).toEqual(['Alpha', 'Charlie', 'Delta']);
    expect(result.total).toBe(3);
  });

  it('treats an empty type list as no filter', () => {
    const result = service.list({ type: [] });
    expect(result.total).toBe(4);
  });

  it('combines all filters together', () => {
    const result = service.list({
      mandatory: 'yes',
      regular: 'yes',
      type: ['expenses'],
    });
    expect(result.items.map((c) => c.name)).toEqual(['Delta']);
    expect(result.total).toBe(1);
  });

  it('treats mandatory="all" / regular="all" as no filter', () => {
    const result = service.list({ mandatory: 'all', regular: 'all' });
    expect(result.total).toBe(4);
  });
});

describe('CategoryService.list — search', () => {
  let service: CategoryService;
  beforeEach(() => {
    service = new CategoryService(new DrizzleRepository(memoryDb(), categories));
    unwrap(service.create({ name: 'Food' }));
    unwrap(service.create({ name: 'Fuel' }));
    unwrap(service.create({ name: 'Rent' }));
    unwrap(service.create({ name: 'Salary' }));
  });

  it('matches names containing the search term (case-insensitive)', () => {
    const result = service.list({ search: 'fu' });
    expect(result.items.map((c) => c.name)).toEqual(['Fuel']);
  });

  it('matches multiple names with a partial term', () => {
    const result = service.list({ search: 'F' });
    expect(result.items.map((c) => c.name)).toEqual(['Food', 'Fuel']);
  });

  it('returns empty result when search matches nothing', () => {
    const result = service.list({ search: 'xyz' });
    expect(result.items).toEqual([]);
    expect(result.total).toBe(0);
    expect(result.totalPages).toBe(0);
  });

  it('treats empty/whitespace search as no filter', () => {
    const result = service.list({ search: '   ' });
    expect(result.total).toBe(4);
  });

  it('combines search with filters', () => {
    unwrap(service.create({ name: 'Fee', mandatory: true }));
    const result = service.list({ search: 'F', mandatory: 'yes' });
    expect(result.items.map((c) => c.name)).toEqual(['Fee']);
  });

  it('treats % in search as a literal character, not a wildcard', () => {
    unwrap(service.create({ name: '50% off' }));
    unwrap(service.create({ name: 'fifty off' }));
    const result = service.list({ search: '50%' });
    expect(result.items.map((c) => c.name)).toEqual(['50% off']);
  });

  it('treats _ in search as a literal character, not a wildcard', () => {
    unwrap(service.create({ name: 'a_b' }));
    unwrap(service.create({ name: 'axb' }));
    const result = service.list({ search: 'a_b' });
    expect(result.items.map((c) => c.name)).toEqual(['a_b']);
  });

  it('matches case-insensitively for non-ASCII (Cyrillic) names', () => {
    const local = new CategoryService(new DrizzleRepository(memoryDb(), categories));
    unwrap(local.create({ name: 'Продукти' }));
    unwrap(local.create({ name: 'Транспорт' }));
    const result = local.list({ search: 'продукти' });
    expect(result.items.map((c) => c.name)).toEqual(['Продукти']);
  });
});

describe('CategoryService.list — pagination', () => {
  let service: CategoryService;
  beforeEach(() => {
    service = new CategoryService(new DrizzleRepository(memoryDb(), categories));
    for (let i = 1; i <= 25; i++) {
      unwrap(service.create({ name: `Cat-${String(i).padStart(2, '0')}` }));
    }
  });

  it('returns page 1 with size 10', () => {
    const result = service.list({ page: 1, size: 10 });
    expect(result.items).toHaveLength(10);
    expect(result.items[0].name).toBe('Cat-01');
    expect(result.total).toBe(25);
    expect(result.totalPages).toBe(3);
    expect(result.page).toBe(1);
    expect(result.size).toBe(10);
  });

  it('returns page 3 with size 10 (partial last page)', () => {
    const result = service.list({ page: 3, size: 10 });
    expect(result.items).toHaveLength(5);
    expect(result.items[0].name).toBe('Cat-21');
    expect(result.totalPages).toBe(3);
  });

  it('returns empty items when page is past the end', () => {
    const result = service.list({ page: 99, size: 10 });
    expect(result.items).toEqual([]);
    expect(result.total).toBe(25);
    expect(result.totalPages).toBe(3);
  });

  it('reflects filtered totals in totalPages', () => {
    const local = new CategoryService(new DrizzleRepository(memoryDb(), categories));
    for (let i = 1; i <= 9; i++) {
      local.create({ name: `Cat-${String(i).padStart(2, '0')}`, mandatory: true });
    }
    for (let i = 10; i <= 25; i++) {
      local.create({ name: `Cat-${String(i).padStart(2, '0')}`, mandatory: false });
    }
    const result = local.list({ mandatory: 'yes', size: 5 });
    expect(result.total).toBe(9);
    expect(result.totalPages).toBe(2);
    expect(result.items).toHaveLength(5);
  });
});

describe('CategoryService.list — alphanumeric order', () => {
  it('orders names alphanumerically ignoring case: numbers, Latin, then Cyrillic in the Ukrainian alphabet', () => {
    const service = new CategoryService(new DrizzleRepository(memoryDb(), categories));
    const names = ['Яблуко', 'Їжа', 'іній', 'исток', 'єнот', 'ель', 'ґанок', 'гора', 'Zoo', 'Food', 'apple', '10 кг'];
    for (const name of names) unwrap(service.create({ name }));
    expect(service.list().items.map((c) => c.name)).toEqual([
      '10 кг',
      'apple',
      'Food',
      'Zoo',
      'гора',
      'ґанок',
      'ель',
      'єнот',
      'исток',
      'іній',
      'Їжа',
      'Яблуко',
    ]);
  });
});

describe('CategoryService.list — unknown sort column', () => {
  it('throws an error naming the column and listing the sortable columns', () => {
    const service = new CategoryService(new DrizzleRepository(memoryDb(), categories));
    expect(() => service.list({ sortBy: 'foo' as never })).toThrow(
      'Cannot sort by "foo". Sortable columns: id, created_at, updated_at, origin, name, mandatory, regular, type, color',
    );
  });
});

describe('CategoryService.list — sortable columns', () => {
  it('sorts by every column of a listed row', () => {
    const service = new CategoryService(new DrizzleRepository(memoryDb(), categories));
    unwrap(service.create({ name: 'Food' }));
    for (const sortBy of Object.keys(service.list().items[0])) {
      expect(() => service.list({ sortBy: sortBy as never })).not.toThrow();
    }
  });
});
