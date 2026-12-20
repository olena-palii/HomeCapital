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
    expect(service.create({ name: 'Food', color: '#2563eb', mandatory: false, regular: false }).ok).toBe(true);
  });

  it.each([
    { bad: 'red', why: 'a name' },
    { bad: '#fff', why: '3-digit shorthand not supported' },
    { bad: '#2563eb0', why: '7 chars' },
    { bad: 'ff0000', why: 'missing #' },
    { bad: '#GGGGGG', why: 'non-hex' },
    { bad: '#ff 000', why: 'whitespace' },
  ])('rejects invalid color "$bad" on add: $why', ({ bad }) => {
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

describe('icon validation', () => {
  it('rejects an icon outside the list', () => {
    const service = new CategoryService(new DrizzleRepository(memoryDb(), categories));
    const res = service.create({ name: 'Food', icon: 'spaceship' });
    expect(res).toEqual({
      ok: false,
      issues: [{ field: 'icon', message: 'Invalid icon: spaceship. Expected format: one of the category icons' }],
    });
  });

  it('an empty icon in an update fails with "Icon is required" and keeps the icon', () => {
    const service = new CategoryService(new DrizzleRepository(memoryDb(), categories));
    const c = unwrap(service.create({ name: 'Food', icon: 'pizza' }));
    const res = service.update(c.id, { icon: '' });
    expect(res).toEqual({ ok: false, issues: [{ field: 'icon', message: 'Icon is required' }] });
    expect(service.get(c.id)?.icon).toBe('pizza');
  });
});
