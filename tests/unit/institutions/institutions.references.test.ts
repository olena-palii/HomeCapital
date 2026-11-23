import { describe, it, expect } from 'vitest';
import { unwrap } from '../helpers';
import { newServices } from './helpers';

const IN_USE =
  'Institutions with related balances or dividends cannot be deleted.\nPlease delete or reassign them first.';

/** Services with the broker IBKR, which has a dividend, and the broker XTB, which has none. */
function setup() {
  const services = newServices();
  const ibkr = unwrap(services.institutions.create({ name: 'Interactive Brokers', code: 'IBKR', kind: 'broker' }));
  const xtb = unwrap(services.institutions.create({ name: 'XTB', code: 'XTB', kind: 'broker' }));
  unwrap(
    services.dividends.create({
      date: '2026-03-10',
      broker_id: ibkr.id,
      stock: 'AAPL',
      original_amount: 10,
      original_currency: 'EUR',
    }),
  );
  return { services, ibkr, xtb };
}

describe('InstitutionService delete with related records', () => {
  it('an institution with dividends cannot be deleted and is reported by name', () => {
    const { services, ibkr, xtb } = setup();
    expect(services.institutions.delete(ibkr.id)).toEqual({ ok: false, issues: [{ message: IN_USE }] });
    const res = unwrap(services.institutions.batchDelete([ibkr.id, xtb.id]));
    expect(res.deleted).toBe(1);
    expect(res.errors.map((e) => [e.row.name, e.message])).toEqual([['Interactive Brokers', IN_USE]]);
    expect(services.institutions.get(ibkr.id)).not.toBeNull();
  });
});

describe('InstitutionService kind change', () => {
  it('a broker with dividends cannot become a bank', () => {
    const { services, ibkr } = setup();
    expect(services.institutions.update(ibkr.id, { kind: 'bank' })).toEqual({
      ok: false,
      issues: [{ message: 'IBKR has dividends, so it must stay a broker.' }],
    });
    expect(services.institutions.get(ibkr.id)?.kind).toBe('broker');
  });

  it('a broker without records becomes a bank', () => {
    const { services, xtb } = setup();
    expect(unwrap(services.institutions.update(xtb.id, { kind: 'bank' })).kind).toBe('bank');
  });
});
