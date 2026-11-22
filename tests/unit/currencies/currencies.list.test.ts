import { describe, it, expect, beforeEach } from 'vitest';
import { CurrencyService } from '@services';
import { memoryDb, DrizzleRepository, currencies } from '@db';

describe('CurrencyService.list', () => {
  let service: CurrencyService;
  beforeEach(() => {
    service = new CurrencyService(new DrizzleRepository(memoryDb(), currencies));
  });

  it('returns the seeded currencies after migrations run', () => {
    const result = service.list();
    expect(result.total).toBeGreaterThan(0);
    expect(result.items.length).toBeGreaterThan(0);
  });

  it('orders defaults first by priority ascending, then non-defaults by code ascending', () => {
    const result = service.list({ size: 1000 });
    const codes = result.items.map((c) => c.code);
    expect(codes.slice(0, 4)).toEqual(['EUR', 'USD', 'UAH', 'CZK']);
    const tail = codes.slice(4);
    const sortedTail = [...tail].sort();
    expect(tail).toEqual(sortedTail);
  });

  it('paginates with page and size, defaulting to size 20', () => {
    const first = service.list();
    expect(first.size).toBe(20);
    expect(first.items).toHaveLength(20);
    const second = service.list({ page: 2, size: 20 });
    expect(second.page).toBe(2);
    expect(second.items[0]).not.toEqual(first.items[0]);
  });

  it('reports total count and total pages alongside items', () => {
    const result = service.list({ size: 50 });
    expect(result.total).toBeGreaterThanOrEqual(150);
    expect(result.totalPages).toBe(Math.ceil(result.total / 50));
  });

  it('searches by code case-insensitively (partial match)', () => {
    const result = service.list({ search: 'eur', size: 1000 });
    const codes = result.items.map((c) => c.code);
    expect(codes).toContain('EUR');
  });

  it('searches by name case-insensitively (partial match)', () => {
    const result = service.list({ search: 'sterling', size: 1000 });
    expect(result.items.some((c) => c.code === 'GBP')).toBe(true);
  });

  it('searches by symbol case-insensitively', () => {
    const result = service.list({ search: '€', size: 1000 });
    expect(result.items.some((c) => c.code === 'EUR')).toBe(true);
  });

  it('keeps defaults pinned at top when search matches both default and non-default rows', () => {
    const result = service.list({ search: 'u', size: 1000 });
    const codes = result.items.map((c) => c.code);
    const firstNonDefaultIndex = result.items.findIndex((c) => !c.default);
    const lastDefaultIndex = result.items.map((c) => c.default).lastIndexOf(true);
    expect(codes).toContain('USD');
    expect(codes).toContain('UAH');
    expect(lastDefaultIndex).toBeLessThan(firstNonDefaultIndex);
  });

  it('returns empty result with zero counts when no row matches the search', () => {
    const result = service.list({ search: 'zzznotacurrency' });
    expect(result.items).toEqual([]);
    expect(result.total).toBe(0);
    expect(result.totalPages).toBe(0);
  });

  it("filters by default='yes' returning only default currencies, ordered by priority ascending", () => {
    const result = service.list({ default: 'yes' });
    expect(result.items.map((c) => c.code)).toEqual(['EUR', 'USD', 'UAH', 'CZK']);
    expect(result.total).toBe(4);
  });

  it("filters by default='no' returning only non-default currencies, ordered by code ascending", () => {
    const result = service.list({ default: 'no', size: 1000 });
    expect(result.total).toBeGreaterThan(0);
    expect(result.items.every((c) => !c.default)).toBe(true);
    const codes = result.items.map((c) => c.code);
    expect(codes).toEqual([...codes].sort());
  });

  it("treats default='all' or omitted filter as no filter", () => {
    const all = service.list({ default: 'all', size: 1000 });
    const omitted = service.list({ size: 1000 });
    expect(all.total).toBe(omitted.total);
    expect(all.items.map((c) => c.code)).toEqual(omitted.items.map((c) => c.code));
  });

  it("combines default='yes' filter with search (returns matching defaults only)", () => {
    const result = service.list({ default: 'yes', search: 'czech' });
    expect(result.items.map((c) => c.code)).toEqual(['CZK']);
    expect(result.items.every((c) => c.default)).toBe(true);
  });
});

describe('CurrencyService.list unknown sort column', () => {
  it('throws an error naming the column and listing the sortable columns', () => {
    const service = new CurrencyService(new DrizzleRepository(memoryDb(), currencies));
    expect(() => service.list({ sortBy: 'foo' as never })).toThrow('Cannot sort by "foo". Sortable columns: ');
  });
});

describe('CurrencyService.list sortable columns', () => {
  it('sorts by every column of a listed row', () => {
    const service = new CurrencyService(new DrizzleRepository(memoryDb(), currencies));
    for (const sortBy of Object.keys(service.list().items[0])) {
      expect(() => service.list({ sortBy: sortBy as never })).not.toThrow();
    }
  });
});

describe('CurrencyService.list defaultCount', () => {
  it('returns the number of default currencies', () => {
    const service = new CurrencyService(new DrizzleRepository(memoryDb(), currencies));
    expect(service.list().defaultCount).toBe(4);
  });

  it('counts every default currency when a search or a page shows only some of them', () => {
    const service = new CurrencyService(new DrizzleRepository(memoryDb(), currencies));
    expect(service.list({ search: 'czech' }).defaultCount).toBe(4);
    expect(service.list({ page: 2, size: 2 }).defaultCount).toBe(4);
  });
});
