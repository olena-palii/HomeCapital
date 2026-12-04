import { describe, it, expect } from 'vitest';
import { CategoryService, UNKNOWN_CATEGORY_ID } from '@services';
import { memoryDb, DrizzleRepository, categories } from '@db';
import { unwrap } from '../helpers';

const IMMUTABLE = 'Unknown is an immutable built-in category';
const BUILT_IN_NAME = 'Unknown is a built-in category name';

function newService(): CategoryService {
  return new CategoryService(new DrizzleRepository(memoryDb(), categories));
}

describe('CategoryService — Unknown and choices', () => {
  it('choices returns Unknown when there are no other categories', () => {
    expect(newService().choices()).toEqual([
      expect.objectContaining({
        id: 0,
        name: 'Unknown',
        mandatory: false,
        regular: false,
        color: '#d1d5db',
      }),
    ]);
  });

  it('choices returns every category by name in alphanumeric order, then Unknown', () => {
    const service = newService();
    for (const name of ['Gift 10', 'bills', 'Gift 9']) unwrap(service.create({ name }));
    expect(service.choices().map((c) => c.name)).toEqual(['bills', 'Gift 9', 'Gift 10', 'Unknown']);
  });

  it('list leaves Unknown out and counts only the user categories', () => {
    const service = newService();
    unwrap(service.create({ name: 'Gifts' }));
    const result = service.list();
    expect(result.items.map((c) => c.name)).toEqual(['Gifts']);
    expect(result.total).toBe(1);
  });

  it('list with a filter that Unknown matches still leaves it out', () => {
    const service = newService();
    unwrap(service.create({ name: 'Gifts' }));
    const result = service.list({ mandatory: 'no', regular: 'no', search: 'unk' });
    expect(result.items).toEqual([]);
    expect(result.total).toBe(0);
  });

  it('get returns Unknown by its id', () => {
    expect(newService().get(UNKNOWN_CATEGORY_ID)?.name).toBe('Unknown');
  });
});

describe('CategoryService — Unknown guards', () => {
  it('update of Unknown fails and changes nothing', () => {
    const service = newService();
    expect(service.update(UNKNOWN_CATEGORY_ID, { color: '#ff0000' })).toEqual({
      ok: false,
      issues: [{ message: IMMUTABLE }],
    });
    expect(service.get(UNKNOWN_CATEGORY_ID)?.color).toBe('#d1d5db');
  });

  it('Unknown has the icon tag, and its icon cannot be changed', () => {
    const service = newService();
    expect(service.update(UNKNOWN_CATEGORY_ID, { icon: 'gift' })).toEqual({
      ok: false,
      issues: [{ message: IMMUTABLE }],
    });
    expect(service.get(UNKNOWN_CATEGORY_ID)?.icon).toBe('tag');
  });

  it('delete of Unknown fails and keeps it', () => {
    const service = newService();
    expect(service.delete(UNKNOWN_CATEGORY_ID)).toEqual({ ok: false, issues: [{ message: IMMUTABLE }] });
    expect(service.get(UNKNOWN_CATEGORY_ID)).not.toBeNull();
  });

  it('create with the Unknown name in another form fails on name', () => {
    expect(newService().create({ name: 'unknowns' })).toEqual({
      ok: false,
      issues: [{ field: 'name', message: BUILT_IN_NAME }],
    });
  });

  it('update of another category to the Unknown name fails on name', () => {
    const service = newService();
    const gifts = unwrap(service.create({ name: 'Gifts' }));
    expect(service.update(gifts.id, { name: 'Unknown' })).toEqual({
      ok: false,
      issues: [{ field: 'name', message: BUILT_IN_NAME }],
    });
    expect(service.get(gifts.id)?.name).toBe('Gifts');
  });

  it('import of a row named Unknown counts it as a duplicate', () => {
    const service = newService();
    const result = service.import([['name'], ['Unknown']]);
    expect([result.imported, result.duplicates, result.failed]).toEqual([0, 1, 0]);
    expect(service.choices().map((c) => c.name)).toEqual(['Unknown']);
  });
});

describe('CategoryService — Unknown in batch operations and export', () => {
  it('batchUpdate by ids skips Unknown and leaves it out of the count', () => {
    const service = newService();
    const gifts = unwrap(service.create({ name: 'Gifts' }));
    expect(unwrap(service.batchUpdate([UNKNOWN_CATEGORY_ID, gifts.id], { color: '#ff0000' }))).toEqual({ updated: 1 });
    expect(service.get(gifts.id)?.color).toBe('#ff0000');
    expect(service.get(UNKNOWN_CATEGORY_ID)?.color).toBe('#d1d5db');
  });

  it('batchUpdate by a filter Unknown matches leaves it unchanged and out of the count', () => {
    const service = newService();
    const gifts = unwrap(service.create({ name: 'Gifts' }));
    const res = unwrap(service.batchUpdate({ excludeIds: [gifts.id] }, { color: '#ff0000' }));
    expect(res).toEqual({ updated: 0 });
    expect(service.get(UNKNOWN_CATEGORY_ID)?.color).toBe('#d1d5db');
  });

  it('batchDelete by ids deletes the others only and reports nothing about Unknown', () => {
    const service = newService();
    const gifts = unwrap(service.create({ name: 'Gifts' }));
    expect(unwrap(service.batchDelete([UNKNOWN_CATEGORY_ID, gifts.id]))).toEqual({ deleted: 1, failed: 0, errors: [] });
    expect(service.get(UNKNOWN_CATEGORY_ID)).not.toBeNull();
    expect(service.get(gifts.id)).toBeNull();
  });

  it('batchDelete by a filter Unknown matches keeps it and leaves it out of the counts', () => {
    const service = newService();
    unwrap(service.create({ name: 'Gifts' }));
    expect(unwrap(service.batchDelete({ mandatory: 'no' }))).toEqual({ deleted: 1, failed: 0, errors: [] });
    expect(service.get(UNKNOWN_CATEGORY_ID)).not.toBeNull();
  });

  it('export by ids or by a filter has no Unknown row', () => {
    const service = newService();
    const gifts = unwrap(service.create({ name: 'Gifts' }));
    const header = ['name'];
    expect(unwrap(service.export([UNKNOWN_CATEGORY_ID, gifts.id], ['name']))).toEqual([header, ['Gifts']]);
    expect(unwrap(service.export({ mandatory: 'no' }, ['name']))).toEqual([header, ['Gifts']]);
  });
});
