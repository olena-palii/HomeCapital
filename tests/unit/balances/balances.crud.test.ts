import { describe, it, expect } from 'vitest';
import { unwrap } from '../helpers';
import { addBalance, newBalanceServices } from './helpers';

const base = { date: '2026-03-10', original_amount: 10, original_currency: 'EUR' };

describe('BalanceService name', () => {
  it('is required', () => {
    const services = newBalanceServices();
    expect(services.balances.create({ ...base, name: '  ' })).toEqual({
      ok: false,
      issues: [{ field: 'name', message: 'Name is required' }],
    });
  });

  it('is up to 100 characters', () => {
    const services = newBalanceServices();
    expect(unwrap(services.balances.create({ ...base, name: 'a'.repeat(100) })).name).toHaveLength(100);
    expect(services.balances.create({ ...base, name: 'a'.repeat(101) })).toEqual({
      ok: false,
      issues: [{ field: 'name', message: 'Name must be 100 characters or less' }],
    });
  });
});

describe('BalanceService.options', () => {
  it("options('name') lists the names of every balance A→Z, each once", () => {
    const services = newBalanceServices();
    addBalance(services, { name: 'Wallet', date: '2020-01-01' });
    addBalance(services, { name: 'Bank B' });
    addBalance(services, { name: 'Bank A' });
    addBalance(services, { name: 'Bank A', date: '2026-03-01' });
    expect(services.balances.options('name')).toEqual(['Bank A', 'Bank B', 'Wallet']);
  });
});

describe('BalanceService.batchUpdate', () => {
  it('changes date, name, original currency, cash, and description', () => {
    const services = newBalanceServices();
    const a = addBalance(services);
    const b = addBalance(services);
    const patch = {
      date: '2026-03-01',
      name: 'Wallet',
      original_currency: 'USD',
      cash: true,
      description: 'Moved',
    };
    expect(unwrap(services.balances.batchUpdate([a.id, b.id], patch))).toEqual({ updated: 2 });
    for (const row of [a, b]) expect(services.balances.get(row.id)).toMatchObject(patch);
  });
});
