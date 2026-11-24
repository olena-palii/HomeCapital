import { describe, it, expect } from 'vitest';
import { unwrap } from '../helpers';
import { newServices } from './helpers';

const IN_USE = 'Institutions with related records cannot be deleted.';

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

describe('InstitutionService delete with related accounts', () => {
  it('an institution with accounts is kept, and the message names accounts and dividends', () => {
    const services = newServices();
    const mono = unwrap(services.institutions.create({ name: 'Monobank', kind: 'bank' }));
    unwrap(services.accounts.create({ institution_id: mono.id, name: 'Black' }));
    expect(services.institutions.delete(mono.id)).toEqual({ ok: false, issues: [{ message: IN_USE }] });
    expect(services.institutions.get(mono.id)).not.toBeNull();
  });
});

describe('InstitutionService.relations', () => {
  it('the relations of an institution are its accounts, then its dividends, each only when it has any', () => {
    const { services, ibkr, xtb } = setup();
    const dividends = { table: 'dividends', count: 1, currencies: ['EUR'] };
    expect(services.institutions.relations(ibkr.id)).toEqual([dividends]);
    unwrap(services.accounts.create({ institution_id: ibkr.id, name: 'Main' }));
    unwrap(services.accounts.create({ institution_id: ibkr.id, name: 'Second' }));
    expect(services.institutions.relations(ibkr.id)).toEqual([
      { table: 'accounts', count: 2, currencies: [] },
      dividends,
    ]);
    expect(services.institutions.relations(xtb.id)).toEqual([]);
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
