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
      unwrap(service.create({ name: 'A', color: '#808080', mandatory: false, regular: false })).id,
      unwrap(service.create({ name: 'B' })).id,
      unwrap(service.create({ name: 'C' })).id,
    ];
  });

  it('updates the given fields on every listed category', () => {
    const { updated } = unwrap(
      service.batchUpdate(ids, {
        mandatory: true,
        color: '#123456',
      }),
    );
    expect(updated).toBe(3);
    for (const id of ids) {
      const c = service.get(id);
      expect(c?.mandatory).toBe(true);
      expect(c?.color).toBe('#123456');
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

  it('rejects a name patch, since names are unique, and changes nothing', () => {
    const res = service.batchUpdate([ids[0]], { name: 'Renamed', color: '#abcdef' });
    expect(res.ok).toBe(false);
    if (!res.ok)
      expect(res.issues).toEqual([{ field: 'name', message: 'Batch update is not supported for name field' }]);
    expect(service.get(ids[0])?.name).toBe('A');
    expect(service.get(ids[0])?.color).toBe('#808080');
  });

  it('batchValues answers the color and the flags the categories share, and null where they differ', () => {
    unwrap(service.batchUpdate(ids, { mandatory: true }));
    unwrap(service.update(ids[1], { regular: true }));
    expect(unwrap(service.batchValues(ids))).toMatchObject({ mandatory: true, regular: null, color: null });
    expect(unwrap(service.batchValues([ids[0]]))).toMatchObject({ color: '#808080', mandatory: true, regular: false });
    expect(Object.keys(unwrap(service.batchValues(ids)))).not.toContain('name');
  });
  it('sets the icon on the selected categories', () => {
    const { updated } = unwrap(service.batchUpdate([ids[0], ids[1]], { icon: 'gift' }));
    expect(updated).toBe(2);
    expect(ids.map((id) => service.get(id)?.icon)).toEqual(['gift', 'gift', 'tag']);
  });

  it('batchValues gives the icon the categories share, and none when they differ', () => {
    unwrap(service.batchUpdate([ids[0]], { icon: 'gift' }));
    expect(unwrap(service.batchValues([ids[1], ids[2]])).icon).toBe('tag');
    expect(unwrap(service.batchValues(ids)).icon).toBeNull();
  });
});

describe('CategoryService.batchUpdate — filter mode', () => {
  let service: CategoryService;

  beforeEach(() => {
    service = new CategoryService(new DrizzleRepository(memoryDb(), categories));
    unwrap(service.create({ name: 'Alpha', mandatory: false, regular: false }));
    unwrap(service.create({ name: 'Bravo', mandatory: true, regular: false }));
    unwrap(service.create({ name: 'Charlie', mandatory: false, regular: true }));
    unwrap(service.create({ name: 'Delta', mandatory: true, regular: true }));
  });

  it('updates every row matching the filter', () => {
    const { updated } = unwrap(service.batchUpdate({ regular: 'no' }, { color: '#abcdef' }));
    expect(updated).toBe(2);
    expect(service.list({ regular: 'no' }).items.every((c) => c.color === '#abcdef')).toBe(true);
    expect(service.list({ regular: 'yes' }).items.every((c) => c.color !== '#abcdef')).toBe(true);
  });

  it('excludes excludeIds from the matched set', () => {
    const expenses = service.list({ regular: 'no' }).items;
    const skip = expenses[0].id;
    const { updated } = unwrap(service.batchUpdate({ regular: 'no', excludeIds: [skip] }, { color: '#abcdef' }));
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
    const res = service.batchUpdate({ regular: 'no' }, { color: 'red' });
    expect(res.ok).toBe(false);
    if (!res.ok) {
      expect(res.issues.some((i) => i.field === 'color' && /Invalid color/.test(i.message))).toBe(true);
    }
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
    unwrap(service.create({ name: 'Alpha' }));
    unwrap(service.create({ name: 'Bravo' }));
    unwrap(service.create({ name: 'Charlie', regular: true }));
    unwrap(service.create({ name: 'Delta', regular: true }));
  });

  it('deletes every row matching the filter', () => {
    const { deleted } = unwrap(service.batchDelete({ regular: 'no' }));
    expect(deleted).toBe(2);
    expect(service.list({ regular: 'no' }).items).toEqual([]);
    expect(service.list({ regular: 'yes' }).total).toBe(2);
  });

  it('excludes excludeIds from the matched set', () => {
    const expenses = service.list({ regular: 'no' }).items;
    const keep = expenses[0].id;
    const { deleted } = unwrap(service.batchDelete({ regular: 'no', excludeIds: [keep] }));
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
