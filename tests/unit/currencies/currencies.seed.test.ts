import { describe, it, expect, beforeEach } from 'vitest';
import { CurrencyService } from '@services';
import type { CurrencyDto } from '@services';
import { memoryDb, DrizzleRepository, currencies } from '@db';

describe('CurrencyService seed migration', () => {
  let service: CurrencyService;
  let all: CurrencyDto[];
  beforeEach(() => {
    service = new CurrencyService(new DrizzleRepository(memoryDb(), currencies));
    all = service.list({ size: 1000 }).items;
  });

  it('produces approximately 155 currency rows', () => {
    expect(all.length).toBeGreaterThanOrEqual(150);
    expect(all.length).toBeLessThan(200);
  });

  it('seeds all codes as exactly 3 characters, uppercase, and unique', () => {
    const codes = all.map((c) => c.code);
    for (const code of codes) {
      expect(code).toMatch(/^[A-Z]{3}$/);
    }
    expect(new Set(codes).size).toBe(codes.length);
  });

  it('seeds exactly 4 rows with default=true and a non-null priority; all others default=false with null priority', () => {
    const defaults = all.filter((c) => c.default);
    const nonDefaults = all.filter((c) => !c.default);
    expect(defaults).toHaveLength(4);
    for (const row of defaults) expect(row.priority).not.toBeNull();
    for (const row of nonDefaults) expect(row.priority).toBeNull();
  });

  it('seeds defaults as EUR=1, USD=2, UAH=3, CZK=4 in that order', () => {
    const defaults = all.filter((c) => c.default).sort((a, b) => (a.priority ?? 0) - (b.priority ?? 0));
    expect(defaults.map((c) => ({ code: c.code, priority: c.priority }))).toEqual([
      { code: 'EUR', priority: 1 },
      { code: 'USD', priority: 2 },
      { code: 'UAH', priority: 3 },
      { code: 'CZK', priority: 4 },
    ]);
  });

  it('seeds EUR with name "Euro" and symbol "€"', () => {
    const eur = all.find((c) => c.code === 'EUR');
    expect(eur).toMatchObject({ name: 'Euro', symbol: '€' });
  });

  it('seeds USD with name "US Dollar" and symbol "$"', () => {
    const usd = all.find((c) => c.code === 'USD');
    expect(usd).toMatchObject({ name: 'US Dollar', symbol: '$' });
  });

  it('seeds UAH with name "Ukrainian Hryvnia" and symbol "₴"', () => {
    const uah = all.find((c) => c.code === 'UAH');
    expect(uah).toMatchObject({ name: 'Ukrainian Hryvnia', symbol: '₴' });
  });

  it('seeds CZK with name "Czech Koruna" and symbol "Kč"', () => {
    const czk = all.find((c) => c.code === 'CZK');
    expect(czk).toMatchObject({ name: 'Czech Koruna', symbol: 'Kč' });
  });

  it('seeds GBP, JPY, and CHF with expected names and symbols', () => {
    expect(all.find((c) => c.code === 'GBP')).toMatchObject({ name: 'Pound Sterling', symbol: '£' });
    expect(all.find((c) => c.code === 'JPY')).toMatchObject({ name: 'Yen', symbol: '¥' });
    expect(all.find((c) => c.code === 'CHF')).toMatchObject({ name: 'Swiss Franc', symbol: 'Fr' });
  });
});
