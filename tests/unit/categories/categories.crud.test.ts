import { describe, it, expect } from 'vitest';
import { CategoryService } from '@services';
import { memoryDb, DrizzleRepository, categories } from '@db';
import { unwrap } from '../helpers';
import { newExpenseServices } from '../expenses/helpers';

describe('CategoryService.update', () => {
  it('updates only the provided fields', () => {
    const service = new CategoryService(new DrizzleRepository(memoryDb(), categories));
    const c = unwrap(service.create({ name: 'Food' }));
    const updated = unwrap(service.update(c.id, { color: '#aabbcc', mandatory: true }));
    expect(updated).toMatchObject({
      id: c.id,
      name: 'Food',
      color: '#aabbcc',
      mandatory: true,
      regular: false,
    });
  });

  it('renames a category', () => {
    const service = new CategoryService(new DrizzleRepository(memoryDb(), categories));
    const c = unwrap(service.create({ name: 'Food' }));
    const updated = unwrap(service.update(c.id, { name: 'Groceries' }));
    expect(updated.name).toBe('Groceries');
  });

  it('returns a not-found issue when id does not exist', () => {
    const service = new CategoryService(new DrizzleRepository(memoryDb(), categories));
    const res = service.update(999, { name: 'X' });
    expect(res).toEqual({ ok: false, issues: [{ message: 'Not found id=999' }] });
  });

  it('leaves the row unchanged when patch is empty (returns current row)', () => {
    const service = new CategoryService(new DrizzleRepository(memoryDb(), categories));
    const c = unwrap(service.create({ name: 'Food' }));
    expect(unwrap(service.update(c.id, {}))).toEqual(c);
  });

  it('succeeds when all fields are sent unchanged', () => {
    const service = new CategoryService(new DrizzleRepository(memoryDb(), categories));
    const c = unwrap(service.create({ name: 'Rent', mandatory: true, regular: true, color: '#aabbcc' }));
    const updated = unwrap(service.update(c.id, { name: 'Rent', mandatory: true, regular: true, color: '#aabbcc' }));
    expect(service.get(c.id)).toEqual(updated);
  });

  it('ignores undefined fields in update (does not overwrite with null)', () => {
    const service = new CategoryService(new DrizzleRepository(memoryDb(), categories));
    const c = unwrap(service.create({ name: 'Food', color: '#aabbcc', mandatory: true }));
    const updated = unwrap(service.update(c.id, { name: 'Groceries', color: undefined, mandatory: undefined }));
    expect(updated).toMatchObject({ name: 'Groceries', color: '#aabbcc', mandatory: true });
  });
});

describe('CategoryService.create', () => {
  it('inserts a category with defaults', () => {
    const service = new CategoryService(new DrizzleRepository(memoryDb(), categories));
    const c = unwrap(service.create({ name: 'Food' }));
    expect(c).toMatchObject({
      name: 'Food',
      mandatory: false,
      regular: false,
      color: '#2563eb',
    });
    expect(c.id).toBeGreaterThan(0);
    expect(typeof c.created_at).toBe('number');
  });

  it('inserts a category with all fields set', () => {
    const service = new CategoryService(new DrizzleRepository(memoryDb(), categories));
    const c = unwrap(
      service.create({
        name: 'Rent',
        mandatory: true,
        regular: true,
        color: '#2563eb',
      }),
    );
    expect(c).toMatchObject({
      name: 'Rent',
      mandatory: true,
      regular: true,
      color: '#2563eb',
    });
  });
});

describe('CategoryService icon', () => {
  it('a category created with an icon returns that icon from get', () => {
    const service = new CategoryService(new DrizzleRepository(memoryDb(), categories));
    const c = unwrap(service.create({ name: 'Food', icon: 'shopping-cart' }));
    expect(service.get(c.id)?.icon).toBe('shopping-cart');
  });

  it('a category takes an icon the groups add, such as tractor', () => {
    const service = new CategoryService(new DrizzleRepository(memoryDb(), categories));
    expect(unwrap(service.create({ name: 'Farm', icon: 'tractor' })).icon).toBe('tractor');
  });

  it('a category created without an icon gets tag', () => {
    const service = new CategoryService(new DrizzleRepository(memoryDb(), categories));
    expect(unwrap(service.create({ name: 'Food' })).icon).toBe('tag');
  });

  it('update changes the icon and keeps the other fields', () => {
    const service = new CategoryService(new DrizzleRepository(memoryDb(), categories));
    const c = unwrap(service.create({ name: 'Rent', mandatory: true, color: '#aabbcc', icon: 'house' }));
    const updated = unwrap(service.update(c.id, { icon: 'hotel' }));
    expect(updated).toMatchObject({ name: 'Rent', mandatory: true, color: '#aabbcc', icon: 'hotel' });
  });
});

describe('CategoryService.get', () => {
  it('returns the category with given id', () => {
    const service = new CategoryService(new DrizzleRepository(memoryDb(), categories));
    const created = unwrap(service.create({ name: 'Food' }));
    const fetched = service.get(created.id);
    expect(fetched).toEqual(created);
  });

  it('returns null when id does not exist', () => {
    const service = new CategoryService(new DrizzleRepository(memoryDb(), categories));
    expect(service.get(999)).toBeNull();
  });
});

describe('CategoryService.delete', () => {
  it('deletes an existing category', () => {
    const service = new CategoryService(new DrizzleRepository(memoryDb(), categories));
    const c = unwrap(service.create({ name: 'Food' }));
    const { deleted } = unwrap(service.delete(c.id));
    expect(deleted).toBe(1);
    expect(service.get(c.id)).toBeNull();
  });

  it('reports deleted:0 when id does not exist (idempotent)', () => {
    const service = new CategoryService(new DrizzleRepository(memoryDb(), categories));
    const { deleted } = unwrap(service.delete(999));
    expect(deleted).toBe(0);
  });
});

describe('CategoryService.update clearing', () => {
  it('update with color \'\' fails with "Color is required" and keeps the colour', () => {
    const service = new CategoryService(new DrizzleRepository(memoryDb(), categories));
    const c = unwrap(service.create({ name: 'Food', color: '#ff0000' }));
    expect(service.update(c.id, { color: '' })).toEqual({
      ok: false,
      issues: [{ field: 'color', message: 'Color is required' }],
    });
    expect(service.get(c.id)?.color).toBe('#ff0000');
  });
});

describe('CategoryService name matching', () => {
  const newService = () => new CategoryService(new DrizzleRepository(memoryDb(), categories));

  it('create rejects "gift" when "Gifts" exists', () => {
    const service = newService();
    unwrap(service.create({ name: 'Gifts' }));
    expect(service.create({ name: 'gift' })).toEqual({ ok: false, issues: [{ message: 'Duplicate entry' }] });
    expect(service.list({}).total).toBe(1);
  });

  it('update renames "Gifts" to "Gift" on the same row', () => {
    const service = newService();
    const c = unwrap(service.create({ name: 'Gifts' }));
    expect(unwrap(service.update(c.id, { name: 'Gift' })).name).toBe('Gift');
  });

  it("update rejects renaming to the plural of another category's name", () => {
    const service = newService();
    unwrap(service.create({ name: 'Gift' }));
    const other = unwrap(service.create({ name: 'Food' }));
    expect(service.update(other.id, { name: 'GIFTS' })).toEqual({
      ok: false,
      issues: [{ message: 'Duplicate entry' }],
    });
    expect(service.get(other.id)?.name).toBe('Food');
  });

  it('create matches Cyrillic names exactly and case-insensitively', () => {
    const service = newService();
    unwrap(service.create({ name: 'Кава' }));
    expect(service.create({ name: 'кава' })).toEqual({ ok: false, issues: [{ message: 'Duplicate entry' }] });
    expect(unwrap(service.create({ name: 'Чай' })).name).toBe('Чай');
  });
});

describe('CategoryService without a target', () => {
  it('a category has no target: it is neither taken nor given, and a file with a target column is imported without it', () => {
    const services = newExpenseServices();
    const food = unwrap(services.categories.create({ name: 'Food', target: 'taxes' } as never));
    expect(food).not.toHaveProperty('target');
    expect(unwrap(services.categories.update(food.id, { target: 'taxes' } as never))).not.toHaveProperty('target');
    expect(services.categories.list().items[0]).not.toHaveProperty('target');
    expect(services.categories.export({}, ['target'] as never)).toMatchObject({ ok: false });

    const result = services.categories.import([
      ['name', 'mandatory', 'regular', 'color', 'target'],
      ['Taxes', 'yes', 'yes', '#a6a6a4', 'taxes'],
    ]);
    expect(result).toMatchObject({ imported: 1, failed: 0 });
    expect(services.categories.describe().importFields.optional).not.toContain('target');
  });
});

describe('CategoryService — no type', () => {
  it('creates, lists, and exports a category without a type', () => {
    const service = new CategoryService(new DrizzleRepository(memoryDb(), categories));
    const created = unwrap(service.create({ name: 'Rent', mandatory: true }));
    expect(created).not.toHaveProperty('type');
    expect(service.list().items[0]).not.toHaveProperty('type');
    expect(service.describe().exportColumns).not.toContain('type');
    expect(service.export({}, ['type' as never])).toMatchObject({ ok: false });
  });
});
