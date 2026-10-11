import { describe, it, expect, beforeEach } from 'vitest';
import { CategoryService } from '@services';
import { memoryDb, DrizzleRepository, categories } from '@db';
import { unwrap } from '../helpers';

describe('CategoryService.batchUpdate', () => {
  let service: CategoryService;
  let ids: number[];

  beforeEach(() => {
    service = new CategoryService(new DrizzleRepository(memoryDb(), categories));
    ids = [
      unwrap(service.create({ name: 'A', color: '#808080', mandatory: false, regular: false, type: 'expenses' })).id,
      unwrap(service.create({ name: 'B' })).id,
      unwrap(service.create({ name: 'C' })).id,
    ];
  });

  it('updates the given fields on every listed category', () => {
    const { updated } = unwrap(
      service.batchUpdate(ids, {
        mandatory: true,
        type: 'taxes',
      }),
    );
    expect(updated).toBe(3);
    for (const id of ids) {
      const c = service.get(id);
      expect(c?.mandatory).toBe(true);
      expect(c?.type).toBe('taxes');
    }
  });

  it('leaves unspecified fields untouched', () => {
    unwrap(service.create({ name: 'Outside' }));
    unwrap(service.batchUpdate(ids, { color: '#abcdef' }));
    for (const id of ids) {
      const c = service.get(id);
      expect(c?.color).toBe('#abcdef');
      expect(c?.mandatory).toBe(false);
    }
  });

  it('does not touch rows whose ids are not in the list', () => {
    const outside = unwrap(service.create({ name: 'Outside' }));
    unwrap(service.batchUpdate(ids, { mandatory: true }));
    expect(service.get(outside.id)?.mandatory).toBe(false);
  });

  it('returns the count of rows actually updated when some ids do not exist', () => {
    const { updated } = unwrap(
      service.batchUpdate([...ids, 9999], {
        regular: true,
      }),
    );
    expect(updated).toBe(3);
  });

  it('returns 0 and does nothing when ids is empty', () => {
    const { updated } = unwrap(service.batchUpdate([], { mandatory: true }));
    expect(updated).toBe(0);
  });

  it('returns 0 when patch is empty', () => {
    const { updated } = unwrap(service.batchUpdate(ids, {}));
    expect(updated).toBe(0);
    for (const id of ids) {
      expect(service.get(id)?.mandatory).toBe(false);
    }
  });

  it('validates color format', () => {
    const res = service.batchUpdate(ids, { color: 'red' });
    expect(res.ok).toBe(false);
    if (!res.ok) {
      expect(res.issues.some((i) => i.field === 'color' && /Invalid color/.test(i.message))).toBe(true);
    }
  });

  it('returns a duplicate issue when patching a unique field would collide within the selection', () => {
    const res = service.batchUpdate(ids, { name: 'Same' });
    expect(res.ok).toBe(false);
    if (!res.ok) expect(res.issues[0].message).toMatch(/duplicate/i);
    expect(service.get(ids[0])?.name).toBe('A');
    expect(service.get(ids[1])?.name).toBe('B');
    expect(service.get(ids[2])?.name).toBe('C');
  });

  it('returns a duplicate issue when patching a unique field would collide with a row outside the selection', () => {
    const outside = unwrap(service.create({ name: 'Outside' }));
    const res = service.batchUpdate(ids, { name: 'Outside' });
    expect(res.ok).toBe(false);
    if (!res.ok) expect(res.issues[0].message).toMatch(/duplicate/i);
    expect(service.get(outside.id)?.name).toBe('Outside');
    expect(service.get(ids[0])?.name).toBe('A');
  });

  it('allows patching a unique field on a single row to a free value', () => {
    const { updated } = unwrap(service.batchUpdate([ids[0]], { name: 'Renamed' }));
    expect(updated).toBe(1);
    expect(service.get(ids[0])?.name).toBe('Renamed');
  });
});

describe('CategoryService.batchUpdate — filter mode', () => {
  let service: CategoryService;

  beforeEach(() => {
    service = new CategoryService(new DrizzleRepository(memoryDb(), categories));
    unwrap(service.create({ name: 'Alpha', type: 'expenses', mandatory: false, regular: false }));
    unwrap(service.create({ name: 'Bravo', type: 'expenses', mandatory: true, regular: false }));
    unwrap(service.create({ name: 'Charlie', type: 'taxes', mandatory: false, regular: true }));
    unwrap(service.create({ name: 'Delta', type: 'taxes', mandatory: true, regular: true }));
  });

  it('updates every row matching the filter', () => {
    const { updated } = unwrap(service.batchUpdate({ type: ['expenses'] }, { color: '#abcdef' }));
    expect(updated).toBe(2);
    expect(service.list({ type: ['expenses'] }).items.every((c) => c.color === '#abcdef')).toBe(true);
    expect(service.list({ type: ['taxes'] }).items.every((c) => c.color !== '#abcdef')).toBe(true);
  });

  it('excludes excludeIds from the matched set', () => {
    const expenses = service.list({ type: ['expenses'] }).items;
    const skip = expenses[0].id;
    const { updated } = unwrap(service.batchUpdate({ type: ['expenses'], excludeIds: [skip] }, { color: '#abcdef' }));
    expect(updated).toBe(1);
    expect(service.get(skip)?.color).not.toBe('#abcdef');
  });

  it('updates every row when selection is {}', () => {
    const { updated } = unwrap(service.batchUpdate({}, { color: '#abcdef' }));
    expect(updated).toBe(4);
    expect(service.list().items.every((c) => c.color === '#abcdef')).toBe(true);
  });

  it('treats { excludeIds: [] } the same as {}', () => {
    const { updated } = unwrap(service.batchUpdate({ excludeIds: [] }, { color: '#abcdef' }));
    expect(updated).toBe(4);
  });

  it('returns 0 when filter matches nothing', () => {
    const { updated } = unwrap(service.batchUpdate({ search: 'no-such-name' }, { color: '#abcdef' }));
    expect(updated).toBe(0);
  });

  it('returns 0 when patch is empty (filter mode)', () => {
    const { updated } = unwrap(service.batchUpdate({}, {}));
    expect(updated).toBe(0);
    for (const c of service.list().items) {
      expect(c.mandatory).toBeDefined();
    }
  });

  it('validates color in filter mode', () => {
    const res = service.batchUpdate({ type: ['expenses'] }, { color: 'red' });
    expect(res.ok).toBe(false);
    if (!res.ok) {
      expect(res.issues.some((i) => i.field === 'color' && /Invalid color/.test(i.message))).toBe(true);
    }
  });

  it('returns a duplicate issue when a filter-mode patch would collide within the matched set', () => {
    const res = service.batchUpdate({ type: ['expenses'] }, { name: 'Same' });
    expect(res.ok).toBe(false);
    if (!res.ok) expect(res.issues[0].message).toMatch(/duplicate/i);
    expect(service.get(service.list({ type: ['expenses'] }).items[0].id)?.name).toBe('Alpha');
  });

  it('returns a duplicate issue when a filter-mode patch would collide with a row outside the matched set', () => {
    const res = service.batchUpdate({ type: ['expenses'] }, { name: 'Charlie' });
    expect(res.ok).toBe(false);
    if (!res.ok) expect(res.issues[0].message).toMatch(/duplicate/i);
  });
});

describe('CategoryService.batchDelete', () => {
  let service: CategoryService;
  let ids: number[];

  beforeEach(() => {
    service = new CategoryService(new DrizzleRepository(memoryDb(), categories));
    ids = [
      unwrap(service.create({ name: 'A' })).id,
      unwrap(service.create({ name: 'B' })).id,
      unwrap(service.create({ name: 'C' })).id,
    ];
  });

  it('deletes every listed category and returns the count', () => {
    const { deleted } = unwrap(service.batchDelete(ids));
    expect(deleted).toBe(3);
    for (const id of ids) {
      expect(service.get(id)).toBeNull();
    }
  });

  it('does not touch rows whose ids are not in the list', () => {
    const outside = unwrap(service.create({ name: 'Outside' }));
    unwrap(service.batchDelete(ids));
    expect(service.get(outside.id)).not.toBeNull();
  });

  it('returns the count of rows actually deleted when some ids do not exist', () => {
    const { deleted } = unwrap(service.batchDelete([...ids, 9999]));
    expect(deleted).toBe(3);
  });

  it('returns 0 and does nothing when ids is empty', () => {
    const { deleted } = unwrap(service.batchDelete([]));
    expect(deleted).toBe(0);
    for (const id of ids) {
      expect(service.get(id)).not.toBeNull();
    }
  });
});

describe('CategoryService.batchDelete — filter mode', () => {
  let service: CategoryService;

  beforeEach(() => {
    service = new CategoryService(new DrizzleRepository(memoryDb(), categories));
    unwrap(service.create({ name: 'Alpha', type: 'expenses' }));
    unwrap(service.create({ name: 'Bravo', type: 'expenses' }));
    unwrap(service.create({ name: 'Charlie', type: 'taxes' }));
    unwrap(service.create({ name: 'Delta', type: 'taxes' }));
  });

  it('deletes every row matching the filter', () => {
    const { deleted } = unwrap(service.batchDelete({ type: ['expenses'] }));
    expect(deleted).toBe(2);
    expect(service.list({ type: ['expenses'] }).items).toEqual([]);
    expect(service.list({ type: ['taxes'] }).total).toBe(2);
  });

  it('excludes excludeIds from the matched set', () => {
    const expenses = service.list({ type: ['expenses'] }).items;
    const keep = expenses[0].id;
    const { deleted } = unwrap(service.batchDelete({ type: ['expenses'], excludeIds: [keep] }));
    expect(deleted).toBe(1);
    expect(service.get(keep)).not.toBeNull();
  });

  it('deletes every row when selection is {}', () => {
    const { deleted } = unwrap(service.batchDelete({}));
    expect(deleted).toBe(4);
    expect(service.list().total).toBe(0);
  });

  it('treats { excludeIds: [] } the same as {}', () => {
    const { deleted } = unwrap(service.batchDelete({ excludeIds: [] }));
    expect(deleted).toBe(4);
  });

  it('returns 0 when filter matches nothing', () => {
    const { deleted } = unwrap(service.batchDelete({ search: 'no-such-name' }));
    expect(deleted).toBe(0);
    expect(service.list().total).toBe(4);
  });
});
