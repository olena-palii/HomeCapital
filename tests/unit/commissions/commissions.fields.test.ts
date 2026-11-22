import { describe, it, expect } from 'vitest';
import { unwrap } from '../helpers';
import { newCommissionServices, addCommission } from './helpers';

const HEADER = ['date', 'original_amount', 'original_currency', 'type'];

describe('CommissionService type', () => {
  it('a commission without a type is stored as other', () => {
    const services = newCommissionServices();
    const created = addCommission(services);
    expect(services.commissions.get(created.id)?.type).toBe('other');
  });

  it('an unknown type fails with the list of types', () => {
    const services = newCommissionServices();
    const res = services.commissions.create({
      date: '2026-03-10',
      original_amount: 10,
      original_currency: 'EUR',
      type: 'fee',
    });
    expect(res.ok).toBe(false);
  });

  it('import reads atm and ATMs as ATM, and a blank type as other', () => {
    const services = newCommissionServices();
    const result = services.commissions.import([
      HEADER,
      ['2026-03-10', '1', 'EUR', 'atm'],
      ['2026-03-11', '2', 'EUR', 'ATMs'],
      ['2026-03-12', '3', 'EUR', ''],
    ]);
    expect(result).toMatchObject({ imported: 3, failed: 0 });
    expect(services.commissions.list({}).items.map((c) => c.type)).toEqual(['other', 'atm', 'atm']);
  });
});

describe('CommissionService type filter', () => {
  it('limits commissions to the chosen types', () => {
    const services = newCommissionServices();
    addCommission(services, { type: 'atm' });
    addCommission(services, { type: 'banking' });
    addCommission(services, { type: 'investment' });
    addCommission(services, {});
    const types = (filter: string[]) => services.commissions.list({ type: filter as never }).items.map((c) => c.type);
    expect(types(['atm', 'investment']).sort()).toEqual(['atm', 'investment']);
    expect(types(['other'])).toEqual(['other']);
    expect(types([])).toHaveLength(4);
  });
});

describe('CommissionService.batchUpdate', () => {
  it('changes date, original currency, type, and description', () => {
    const services = newCommissionServices();
    const a = addCommission(services);
    const b = addCommission(services);
    const untouched = addCommission(services, { type: 'atm' });
    expect(
      unwrap(
        services.commissions.batchUpdate([a.id, b.id], {
          date: '2026-03-01',
          original_currency: 'USD',
          type: 'banking',
          description: 'Monthly',
        }),
      ),
    ).toEqual({ updated: 2 });
    for (const c of [a, b]) {
      expect(services.commissions.get(c.id)).toMatchObject({
        date: '2026-03-01',
        original_currency: 'USD',
        type: 'banking',
        description: 'Monthly',
      });
    }
    expect(services.commissions.get(untouched.id)).toMatchObject({
      date: '2026-03-10',
      original_currency: 'EUR',
      type: 'atm',
      description: null,
    });
  });
});
