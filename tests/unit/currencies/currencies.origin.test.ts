import { describe, it, expect } from 'vitest';
import { CurrencyService } from '@services';
import { memoryDb, DrizzleRepository, currencies } from '@db';

function newService() {
  return new CurrencyService(new DrizzleRepository(memoryDb(), currencies));
}

describe('CurrencyService origin', () => {
  it('migration marks every seeded currency as preloaded', () => {
    const origins = new Set(
      newService()
        .list({ size: 1000 })
        .items.map((c) => c.origin),
    );
    expect([...origins]).toEqual(['preloaded']);
  });

  it('currency favorite and reorder keep origin', () => {
    const service = newService();
    const code = (c: string) => service.list({ size: 1000 }).items.find((x) => x.code === c)!;
    service.favorite(code('GBP').id);
    service.moveUp(code('GBP').id);
    service.moveDown(code('EUR').id);
    service.unfavorite(code('USD').id);
    const touched = ['GBP', 'EUR', 'USD'].map((c) => code(c).origin);
    expect(touched).toEqual(['preloaded', 'preloaded', 'preloaded']);
  });
});
