import { describe, it, expect } from 'vitest';
import { CategoryService } from '@services';
import { memoryDb, DrizzleRepository, categories } from '@db';
import { unwrap } from '../helpers';

function newService() {
  return new CategoryService(new DrizzleRepository(memoryDb(), categories));
}

describe('CategoryService origin', () => {
  it('category create sets origin manual', () => {
    const service = newService();
    const c = unwrap(service.create({ name: 'Food' }));
    expect(c.origin).toBe('manual');
  });

  it('category import sets origin imported', () => {
    const service = newService();
    service.import([['name'], ['Food']]);
    expect(service.list().items[0].origin).toBe('imported');
  });

  it('category update sets origin manual', () => {
    const service = newService();
    service.import([['name'], ['Food']]);
    const id = service.list().items[0].id;
    const updated = unwrap(service.update(id, { color: '#aabbcc' }));
    expect(updated.origin).toBe('manual');
  });

  it('category batchUpdate sets origin manual on every selected row', () => {
    const service = newService();
    service.import([['name'], ['Food'], ['Rent']]);
    const ids = service.list().items.map((c) => c.id);
    unwrap(service.batchUpdate(ids, { regular: true }));
    expect(service.list().items.map((c) => c.origin)).toEqual(['manual', 'manual']);
  });

  it('create, update, and import ignore origin supplied by the caller', () => {
    const service = newService();
    const created = unwrap(service.create({ name: 'Food', origin: 'fetched' } as never));
    const updated = unwrap(service.update(created.id, { name: 'Groceries', origin: 'preloaded' } as never));
    service.import([
      ['name', 'origin'],
      ['Rent', 'fetched'],
    ]);
    const imported = service.list({ search: 'Rent' }).items[0];
    expect([created.origin, updated.origin, imported.origin]).toEqual(['manual', 'manual', 'imported']);
  });
});
