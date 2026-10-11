import { describe, it, expect } from 'vitest';
import { CategoryService } from '@services';
import { memoryDb, DrizzleRepository, categories } from '@db';

function newService() {
  return new CategoryService(new DrizzleRepository(memoryDb(), categories));
}

function names(count: number, prefix = 'Cat'): string[][] {
  return Array.from({ length: count }, (_, i) => [`${prefix} ${i}`]);
}

describe('CategoryService.import (large files)', () => {
  it('category import of 1,500 rows imports all of them', () => {
    const service = newService();
    const res = service.import([['name'], ...names(1500)]);
    expect(res).toMatchObject({ imported: 1500, duplicates: 0, failed: 0 });
    expect(service.list().total).toBe(1500);
  });

  it('category import of 1,500 rows detects duplicates against the DB and within the file', () => {
    const service = newService();
    service.import([['name'], ['Cat 1200']]);
    const res = service.import([['name'], ...names(1500), ['Cat 1499']]);
    expect(res).toMatchObject({ imported: 1499, duplicates: 2, failed: 0 });
    expect(service.list().total).toBe(1500);
  });
});
