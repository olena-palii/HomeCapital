import { describe, it, expect } from 'vitest';
import { CategoryService } from '@services';
import { memoryDb, DrizzleRepository, categories } from '@db';
import { unwrap } from '../helpers';

describe('name length validation', () => {
  it('accepts a name of exactly 100 characters', () => {
    const service = new CategoryService(new DrizzleRepository(memoryDb(), categories));
    expect(service.create({ name: 'a'.repeat(100) }).ok).toBe(true);
  });

  it('rejects a name longer than 100 characters', () => {
    const service = new CategoryService(new DrizzleRepository(memoryDb(), categories));
    const res = service.create({ name: 'a'.repeat(101) });
    expect(res.ok).toBe(false);
    if (!res.ok) expect(res.issues).toContainEqual({ field: 'name', message: 'Name must be 100 characters or less' });
  });

  it('rejects an empty name', () => {
    const service = new CategoryService(new DrizzleRepository(memoryDb(), categories));
    const res = service.create({ name: '' });
    expect(res.ok).toBe(false);
    if (!res.ok) expect(res.issues).toContainEqual({ field: 'name', message: 'Name is required' });
  });
});

describe('color validation', () => {
  it('accepts a valid #RRGGBB color with all fields set', () => {
    const service = new CategoryService(new DrizzleRepository(memoryDb(), categories));
    expect(
      service.create({ name: 'Food', color: '#2563eb', mandatory: false, regular: false, type: 'expenses' }).ok,
    ).toBe(true);
  });

  it.each([
    'red',
    '#fff', // 3-digit shorthand not supported
    '#2563eb0', // 7 chars
    'ff0000', // missing #
    '#GGGGGG', // non-hex
    '#ff 000', // whitespace
  ])('rejects invalid color "%s" on add', (bad) => {
    const service = new CategoryService(new DrizzleRepository(memoryDb(), categories));
    const res = service.create({ name: 'X', color: bad });
    expect(res.ok).toBe(false);
    if (!res.ok) {
      expect(res.issues.some((i) => i.field === 'color' && /Invalid color/.test(i.message))).toBe(true);
    }
  });

  it('rejects invalid color on update', () => {
    const service = new CategoryService(new DrizzleRepository(memoryDb(), categories));
    const c = unwrap(service.create({ name: 'Food' }));
    const res = service.update(c.id, { color: 'red' });
    expect(res.ok).toBe(false);
    if (!res.ok) {
      expect(res.issues.some((i) => i.field === 'color' && /Invalid color/.test(i.message))).toBe(true);
    }
  });
});

describe('unique name validation', () => {
  it('returns a duplicate issue on duplicate name when adding', () => {
    const service = new CategoryService(new DrizzleRepository(memoryDb(), categories));
    unwrap(service.create({ name: 'Food' }));
    const res = service.create({ name: 'Food' });
    expect(res.ok).toBe(false);
    if (!res.ok) expect(res.issues[0].message).toMatch(/duplicate/i);
  });

  it('returns a duplicate issue on duplicate name when renaming', () => {
    const service = new CategoryService(new DrizzleRepository(memoryDb(), categories));
    unwrap(service.create({ name: 'Food' }));
    const other = unwrap(service.create({ name: 'Rent' }));
    const res = service.update(other.id, { name: 'Food' });
    expect(res.ok).toBe(false);
    if (!res.ok) expect(res.issues[0].message).toMatch(/duplicate/i);
  });

  it('allows updating a category to its own name', () => {
    const service = new CategoryService(new DrizzleRepository(memoryDb(), categories));
    const c = unwrap(service.create({ name: 'Food' }));
    const updated = unwrap(service.update(c.id, { name: 'Food' }));
    expect(service.get(c.id)).toEqual(updated);
  });
});

describe('type validation', () => {
  it('accepts the type commissions', () => {
    const service = new CategoryService(new DrizzleRepository(memoryDb(), categories));
    unwrap(service.create({ name: 'Bank', type: 'commissions' }));
    expect(service.list().items[0].type).toBe('commissions');
  });

  it('rejects the type fees', () => {
    const service = new CategoryService(new DrizzleRepository(memoryDb(), categories));
    const res = service.create({ name: 'Bank', type: 'fees' });
    expect(res.ok).toBe(false);
    if (!res.ok) expect(res.issues.some((i) => i.field === 'type')).toBe(true);
  });
});
