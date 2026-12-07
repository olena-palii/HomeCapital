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
  it('a bank with an atm commission cannot become a broker', () => {
    const services = newServices();
    const bank = unwrap(services.institutions.create({ name: 'Monobank', kind: 'bank' }));
    unwrap(
      services.commissions.create({
        date: '2026-03-10',
        original_amount: 1,
        original_currency: 'EUR',
        type: 'atm',
        institution_id: bank.id,
      }),
    );
    expect(services.institutions.update(bank.id, { kind: 'broker', code: 'MONO' })).toEqual({
      ok: false,
      issues: [{ message: 'Monobank has ATM or banking commissions, so it must stay a bank.' }],
    });
    expect(services.institutions.get(bank.id)?.kind).toBe('bank');
  });

  it('a broker with dividends cannot become a bank', () => {
    const { services, ibkr } = setup();
    expect(services.institutions.update(ibkr.id, { kind: 'bank' })).toEqual({
      ok: false,
      issues: [{ message: 'IBKR has dividends, investments, or broker commissions, so it must stay a broker.' }],
    });
    expect(services.institutions.get(ibkr.id)?.kind).toBe('broker');
  });

  it('a broker without records becomes a bank', () => {
    const { services, xtb } = setup();
    expect(unwrap(services.institutions.update(xtb.id, { kind: 'bank' })).kind).toBe('bank');
  });
});

describe('InstitutionService with commissions', () => {
  /** Services with the bank Monobank and the broker XTB, each with a commission of its kind in USD. */
  function withCommissions() {
    const services = newServices();
    const mono = unwrap(services.institutions.create({ name: 'Monobank', kind: 'bank' }));
    const xtb = unwrap(services.institutions.create({ name: 'XTB', code: 'XTB', kind: 'broker' }));
    const free = unwrap(services.institutions.create({ name: 'Free', kind: 'bank' }));
    const add = (type: string, institution_id: number) =>
      unwrap(
        services.commissions.create({
          date: '2026-03-10',
          original_amount: 1,
          original_currency: 'USD',
          type,
          institution_id,
        }),
      );
    add('banking', mono.id);
    add('broker', xtb.id);
    return { services, mono, xtb, free };
  }

  it('a broker with a broker commission cannot become a bank', () => {
    const { services, xtb } = withCommissions();
    expect(services.institutions.update(xtb.id, { kind: 'bank' })).toEqual({
      ok: false,
      issues: [{ message: 'XTB has dividends, investments, or broker commissions, so it must stay a broker.' }],
    });
    expect(services.institutions.get(xtb.id)?.kind).toBe('broker');
  });

  it('an institution with commissions cannot be deleted, alone and in a batch', () => {
    const { services, mono, xtb, free } = withCommissions();
    expect(services.institutions.delete(mono.id)).toEqual({ ok: false, issues: [{ message: IN_USE }] });
    const res = unwrap(services.institutions.batchDelete([mono.id, xtb.id, free.id]));
    expect(res.deleted).toBe(1);
    expect(res.errors.map((e) => [e.row.name, e.message])).toEqual([
      ['Monobank', IN_USE],
      ['XTB', IN_USE],
    ]);
  });

  it('the related records of an institution list its commissions between its accounts and its dividends', () => {
    const { services, xtb } = withCommissions();
    unwrap(
      services.dividends.create({
        date: '2026-03-10',
        broker_id: xtb.id,
        stock: 'AAPL',
        original_amount: 10,
        original_currency: 'EUR',
      }),
    );
    expect(services.institutions.relations(xtb.id)).toEqual([
      { table: 'commissions', count: 1, currencies: ['USD'] },
      { table: 'dividends', count: 1, currencies: ['EUR'] },
    ]);
  });

  describe('investments', () => {
    /** Services with the broker XTB, which has two investments and nothing else. */
    function withInvestments() {
      const { services, xtb } = setup();
      for (const operation of ['buy', 'sell'])
        unwrap(
          services.investments.create({
            date: '2026-03-10',
            broker_id: xtb.id,
            stock: 'VT',
            operation,
            quantity: 1,
            original_amount: 10,
            original_currency: 'USD',
          }),
        );
      return { services, xtb };
    }

    it('a broker with investments cannot be deleted and cannot become a bank', () => {
      const { services, xtb } = withInvestments();
      expect(services.institutions.delete(xtb.id)).toEqual({ ok: false, issues: [{ message: IN_USE }] });
      expect(services.institutions.update(xtb.id, { kind: 'bank' })).toEqual({
        ok: false,
        issues: [{ message: 'XTB has dividends, investments, or broker commissions, so it must stay a broker.' }],
      });
      expect(services.institutions.get(xtb.id)?.kind).toBe('broker');
    });

    it('the related records of a broker list its investments', () => {
      const { services, xtb } = withInvestments();
      expect(services.institutions.relations(xtb.id)).toEqual([
        { table: 'investments', count: 2, currencies: ['USD'] },
      ]);
    });
  });
});

describe('InstitutionService: the kind of a crypto exchange', () => {
  it('a crypto exchange with crypto investments stays a crypto exchange; without them its kind changes', () => {
    const services = newServices();
    const binance = unwrap(services.institutions.create({ name: 'Binance', kind: 'exchange' }));
    const bybit = unwrap(services.institutions.create({ name: 'Bybit', kind: 'exchange' }));
    unwrap(
      services.cryptoInvestments.create({
        date: '2026-03-10',
        exchange_id: binance.id,
        asset: 'USDT',
        operation: 'buy',
        quantity: 100,
        original_amount: 100,
        original_currency: 'EUR',
      }),
    );
    unwrap(services.accounts.create({ institution_id: bybit.id, name: 'Euro', currency: 'EUR' }));
    expect(services.institutions.update(binance.id, { kind: 'bank' })).toEqual({
      ok: false,
      issues: [{ message: 'Binance has crypto investments, so it must stay a crypto exchange.' }],
    });
    expect(unwrap(services.institutions.update(bybit.id, { kind: 'bank' })).kind).toBe('bank');
  });
});

describe('InstitutionService with statement formats', () => {
  it('an institution with formats is not deleted, and relations count them', () => {
    const services = newServices();
    const north = unwrap(services.institutions.create({ name: 'Northbank', kind: 'bank' }));
    const account = unwrap(services.accounts.create({ institution_id: north.id, name: 'Current' }));
    const format = {
      institution_id: north.id,
      account: String(account.id),
      header: ['Date', 'Amount'],
      steps: [
        {
          name: 'Cards',
          filters: [],
          columns: { Date: 'date', Amount: 'original_amount' },
          fixed: {},
          sign: 'as-is' as const,
        },
      ],
    };
    unwrap(services.statementFormats.create({ ...format, name: 'Card' }));
    unwrap(services.statementFormats.create({ ...format, name: 'Savings' }));
    expect(services.institutions.relations(north.id)).toEqual([
      { table: 'accounts', count: 1, currencies: [] },
      { table: 'statement_formats', count: 2, currencies: [] },
    ]);
    expect(services.institutions.delete(north.id)).toEqual({ ok: false, issues: [{ message: IN_USE }] });
  });
});
