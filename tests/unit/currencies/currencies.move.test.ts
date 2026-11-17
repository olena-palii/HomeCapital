import { describe, it, expect, beforeEach } from 'vitest';
import { CurrencyService } from '@services';
import type { CurrencyDto } from '@services';
import { memoryDb, DrizzleRepository, currencies } from '@db';

function row(service: CurrencyService, code: string): CurrencyDto {
  const found = service.list({ size: 1000 }).items.find((c) => c.code === code);
  if (!found) throw new Error(`expected currency ${code} not found`);
  return found;
}

describe('CurrencyService.moveUp', () => {
  let service: CurrencyService;
  beforeEach(() => {
    service = new CurrencyService(new DrizzleRepository(memoryDb(), currencies));
  });

  it('swaps priority with the default neighbor above', () => {
    // seed: EUR=1, USD=2, UAH=3, CZK=4. Move UAH up — should swap with USD.
    const uah = row(service, 'UAH');
    const result = service.moveUp(uah.id);
    expect(result.ok).toBe(true);

    const defaults = service.list({ default: 'yes' }).items;
    expect(defaults.map((c) => ({ code: c.code, priority: c.priority }))).toEqual([
      { code: 'EUR', priority: 1 },
      { code: 'UAH', priority: 2 },
      { code: 'USD', priority: 3 },
      { code: 'CZK', priority: 4 },
    ]);
  });

  it('returns ok with no change when currency is already the top default', () => {
    const eur = row(service, 'EUR');
    expect(eur.priority).toBe(1);

    const result = service.moveUp(eur.id);
    expect(result.ok).toBe(true);

    const after = row(service, 'EUR');
    expect(after.priority).toBe(1);
  });

  it('returns ok with no change when currency is not a default', () => {
    const gbp = row(service, 'GBP');
    expect(gbp.default).toBe(false);

    const result = service.moveUp(gbp.id);
    expect(result.ok).toBe(true);

    const after = row(service, 'GBP');
    expect(after.default).toBe(false);
    expect(after.priority).toBeNull();
  });

  it('returns errorNotFound issue when id does not exist', () => {
    const result = service.moveUp(99999);
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.issues[0].message).toMatch(/99999/);
  });
});

describe('CurrencyService.moveDown', () => {
  let service: CurrencyService;
  beforeEach(() => {
    service = new CurrencyService(new DrizzleRepository(memoryDb(), currencies));
  });

  it('swaps priority with the default neighbor below', () => {
    // seed: EUR=1, USD=2, UAH=3, CZK=4. Move USD down — should swap with UAH.
    const usd = row(service, 'USD');
    const result = service.moveDown(usd.id);
    expect(result.ok).toBe(true);

    const defaults = service.list({ default: 'yes' }).items;
    expect(defaults.map((c) => ({ code: c.code, priority: c.priority }))).toEqual([
      { code: 'EUR', priority: 1 },
      { code: 'UAH', priority: 2 },
      { code: 'USD', priority: 3 },
      { code: 'CZK', priority: 4 },
    ]);
  });

  it('returns ok with no change when currency is already the bottom default', () => {
    const czk = row(service, 'CZK');
    expect(czk.priority).toBe(4);

    const result = service.moveDown(czk.id);
    expect(result.ok).toBe(true);

    const after = row(service, 'CZK');
    expect(after.priority).toBe(4);
  });

  it('returns ok with no change when currency is not a default', () => {
    const gbp = row(service, 'GBP');
    expect(gbp.default).toBe(false);

    const result = service.moveDown(gbp.id);
    expect(result.ok).toBe(true);

    const after = row(service, 'GBP');
    expect(after.default).toBe(false);
    expect(after.priority).toBeNull();
  });

  it('returns errorNotFound issue when id does not exist', () => {
    const result = service.moveDown(99999);
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.issues[0].message).toMatch(/99999/);
  });
});
