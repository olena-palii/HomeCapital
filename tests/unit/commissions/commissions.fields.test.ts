import { describe, it, expect } from 'vitest';
import { unwrap } from '../helpers';
import { newCommissionServices, addCommission } from './helpers';

const BASE = { date: '2026-03-10', original_amount: 10, original_currency: 'EUR' };
const HEADER = ['date', 'original_amount', 'original_currency', 'type'];

describe('CommissionService type', () => {
  it('a commission without a type is unknown; other and investment are rejected with the list of types', () => {
    const services = newCommissionServices();
    const created = addCommission(services);
    expect(services.commissions.get(created.id)?.type).toBe('unknown');
    for (const type of ['other', 'investment']) {
      const res = services.commissions.create({
        date: '2026-03-10',
        original_amount: 10,
        original_currency: 'EUR',
        type,
      });
      expect(res).toMatchObject({ ok: false, issues: [{ field: 'type' }] });
      const message = res.ok ? '' : res.issues[0].message;
      for (const valid of ['atm', 'banking', 'broker', 'unknown']) expect(message).toContain(valid);
    }
  });

  it('import reads atm and ATMs as ATM, and a blank type as unknown', () => {
    const services = newCommissionServices();
    const result = services.commissions.import([
      HEADER,
      ['2026-03-10', '1', 'EUR', 'atm'],
      ['2026-03-11', '2', 'EUR', 'ATMs'],
      ['2026-03-12', '3', 'EUR', ''],
    ]);
    expect(result).toMatchObject({ imported: 3, failed: 0 });
    expect(services.commissions.list({}).items.map((c) => c.type)).toEqual(['unknown', 'atm', 'atm']);
  });
});

describe('CommissionService investment', () => {
  it('a broker commission is stored as an investment even when sent false', () => {
    const services = newCommissionServices();
    const created = addCommission(services, { type: 'broker', investment: false });
    expect(services.commissions.get(created.id)?.investment).toBe(true);
  });
});

describe('CommissionService investment of other types', () => {
  it('an update to a broker type written with spaces around it answers the commission as an investment', () => {
    const services = newCommissionServices();
    const created = addCommission(services, { type: 'banking', investment: false });
    const updated = unwrap(services.commissions.update(created.id, { type: ' broker ', investment: false }));
    expect(updated).toMatchObject({ type: 'broker', investment: true });
    expect(services.commissions.get(created.id)?.investment).toBe(true);
  });

  it('a banking commission keeps the investment it was sent, and is not an investment without one', () => {
    const services = newCommissionServices();
    const sent = addCommission(services, { type: 'banking', investment: true });
    const left = addCommission(services, { type: 'banking' });
    expect(services.commissions.get(sent.id)?.investment).toBe(true);
    expect(services.commissions.get(left.id)?.investment).toBe(false);
  });
});

describe('CommissionService.import investment', () => {
  it('reads Investment as yes / no; a blank cell is no, and yes for broker', () => {
    const services = newCommissionServices();
    const result = services.commissions.import([
      ['date', 'original_amount', 'original_currency', 'type', 'investment'],
      ['2026-03-10', '1', 'EUR', 'banking', 'yes'],
      ['2026-03-11', '2', 'EUR', 'banking', 'no'],
      ['2026-03-12', '3', 'EUR', 'banking', ''],
      ['2026-03-13', '4', 'EUR', 'broker', ''],
    ]);
    expect(result).toMatchObject({ imported: 4, failed: 0 });
    const rows = services.commissions.list({ sortBy: 'date', sortOrder: 'asc' }).items;
    expect(rows.map((c) => c.investment)).toEqual([true, false, false, true]);
  });
});

describe('CommissionService type filter', () => {
  it('limits commissions to the chosen types', () => {
    const services = newCommissionServices();
    addCommission(services, { type: 'atm' });
    addCommission(services, { type: 'banking' });
    addCommission(services, { type: 'broker' });
    addCommission(services, {});
    const types = (filter: string[]) => services.commissions.list({ type: filter as never }).items.map((c) => c.type);
    expect(types(['atm', 'broker']).sort()).toEqual(['atm', 'broker']);
    expect(types(['unknown'])).toEqual(['unknown']);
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

describe('CommissionService institution', () => {
  /** Services with the bank Monobank and the broker IBKR "Interactive Brokers". */
  function setup() {
    const services = newCommissionServices();
    const bank = unwrap(services.institutions.create({ name: 'Monobank', kind: 'bank' }));
    const broker = unwrap(services.institutions.create({ name: 'Interactive Brokers', code: 'IBKR', kind: 'broker' }));
    return { services, bank, broker };
  }

  it('an atm or banking commission takes a bank; a broker is rejected with "Institution must be a bank"', () => {
    const { services, bank, broker } = setup();
    for (const type of ['atm', 'banking']) {
      expect(addCommission(services, { type, institution_id: bank.id }).institution_id).toBe(bank.id);
      expect(services.commissions.create({ ...BASE, type, institution_id: broker.id })).toEqual({
        ok: false,
        issues: [{ field: 'institution_id', message: 'Institution must be a bank' }],
      });
    }
    const stored = addCommission(services, { type: 'atm', institution_id: bank.id });
    expect(services.commissions.update(stored.id, { institution_id: broker.id })).toMatchObject({ ok: false });
    expect(services.commissions.update(stored.id, { type: 'broker' })).toEqual({
      ok: false,
      issues: [{ field: 'institution_id', message: 'Institution must be a broker' }],
    });
  });

  it('a broker commission takes a broker; a bank is rejected with "Institution must be a broker"', () => {
    const { services, bank, broker } = setup();
    expect(addCommission(services, { type: 'broker', institution_id: broker.id }).institution_id).toBe(broker.id);
    expect(services.commissions.create({ ...BASE, type: 'broker', institution_id: bank.id })).toEqual({
      ok: false,
      issues: [{ field: 'institution_id', message: 'Institution must be a broker' }],
    });
    expect(
      services.commissions.import([
        [...HEADER, 'institution'],
        ['2026-03-10', '1', 'EUR', 'broker', 'Monobank'],
      ]).failedRows[1],
    ).toContain('Institution must be a broker');
  });

  it('a commission may have no institution; an unknown type takes none', () => {
    const { services, bank } = setup();
    const created = addCommission(services, { type: 'atm' });
    expect(services.commissions.get(created.id)?.institution_id).toBeNull();
    expect(addCommission(services, { type: 'atm', institution_id: null }).institution_id).toBeNull();
    const withBank = addCommission(services, { type: 'atm', institution_id: bank.id });
    const cleared = unwrap(services.commissions.update(withBank.id, { institution_id: null }));
    expect(cleared.institution_id).toBeNull();
    expect(services.commissions.create({ ...BASE, institution_id: bank.id })).toMatchObject({
      ok: false,
      issues: [{ field: 'institution_id' }],
    });
  });

  it('import finds the institution by name or code ignoring case; an unknown one fails the row', () => {
    const { services, bank, broker } = setup();
    const result = services.commissions.import([
      [...HEADER, 'institution'],
      ['2026-03-10', '1', 'EUR', 'atm', 'monobank'],
      ['2026-03-11', '2', 'EUR', 'broker', 'ibkr'],
      ['2026-03-12', '3', 'EUR', 'broker', 'Interactive Brokers'],
      ['2026-03-13', '4', 'EUR', 'atm', 'Nowhere'],
    ]);
    expect([result.imported, result.failed]).toEqual([3, 1]);
    expect(result.failedRows[1]).toContain('Unknown institution: Nowhere');
    const ids = services.commissions.list({ sortBy: 'date', sortOrder: 'asc' }).items.map((c) => c.institution_id);
    expect(ids).toEqual([bank.id, broker.id, broker.id]);
  });
});

describe('CommissionService.batchUpdate of the institution', () => {
  function setup() {
    const services = newCommissionServices();
    const bank = unwrap(services.institutions.create({ name: 'Monobank', kind: 'bank' }));
    const broker = unwrap(services.institutions.create({ name: 'Interactive Brokers', code: 'IBKR', kind: 'broker' }));
    const institutionOf = (id: number) => services.commissions.get(id)?.institution_id;
    return { services, bank, broker, institutionOf };
  }

  it('sets an institution of the kind the type of every selected commission needs, and clears it', () => {
    const { services, bank, institutionOf } = setup();
    const atm = addCommission(services, { type: 'atm' });
    const banking = addCommission(services, { type: 'banking' });
    expect(unwrap(services.commissions.batchUpdate([atm.id, banking.id], { institution_id: bank.id }))).toEqual({
      updated: 2,
    });
    expect([institutionOf(atm.id), institutionOf(banking.id)]).toEqual([bank.id, bank.id]);
    expect(unwrap(services.commissions.batchUpdate([atm.id, banking.id], { institution_id: null }))).toEqual({
      updated: 2,
    });
    expect([institutionOf(atm.id), institutionOf(banking.id)]).toEqual([null, null]);
  });

  it('is rejected, and changes nothing, when a selected commission is of a type that needs another kind', () => {
    const { services, bank, institutionOf } = setup();
    const atm = addCommission(services, { type: 'atm' });
    const ofBroker = addCommission(services, { type: 'broker' });
    const plain = addCommission(services);
    expect(services.commissions.batchUpdate([atm.id, ofBroker.id], { institution_id: bank.id })).toEqual({
      ok: false,
      issues: [{ field: 'institution_id', message: 'Institution must be a broker' }],
    });
    expect(services.commissions.batchUpdate([atm.id, plain.id], { institution_id: bank.id })).toEqual({
      ok: false,
      issues: [{ field: 'institution_id', message: 'Institution is not allowed for an unknown type' }],
    });
    expect([institutionOf(atm.id), institutionOf(ofBroker.id)]).toEqual([null, null]);
  });

  it('with a type in the same update, the institution is of the kind that type needs', () => {
    const { services, bank, broker, institutionOf } = setup();
    const atm = addCommission(services, { type: 'atm' });
    const plain = addCommission(services);
    expect(
      unwrap(services.commissions.batchUpdate([atm.id, plain.id], { type: 'broker', institution_id: broker.id })),
    ).toEqual({ updated: 2 });
    expect([institutionOf(atm.id), institutionOf(plain.id)]).toEqual([broker.id, broker.id]);
    expect(
      services.commissions.batchUpdate([atm.id, plain.id], { type: 'banking', institution_id: broker.id }),
    ).toEqual({ ok: false, issues: [{ field: 'institution_id', message: 'Institution must be a bank' }] });
    expect(unwrap(services.commissions.batchUpdate([atm.id], { type: 'banking', institution_id: bank.id }))).toEqual({
      updated: 1,
    });
    expect(institutionOf(atm.id)).toBe(bank.id);
  });
});

describe('CommissionService institution in the list', () => {
  function setup() {
    const services = newCommissionServices();
    // Stored in this order; by name Alfa sorts before Interactive Brokers and Monobank.
    const mono = unwrap(services.institutions.create({ name: 'Monobank', kind: 'bank' }));
    const alfa = unwrap(services.institutions.create({ name: 'alfa', kind: 'bank' }));
    const ibkr = unwrap(services.institutions.create({ name: 'Interactive Brokers', code: 'IBKR', kind: 'broker' }));
    const atMono = addCommission(services, { type: 'atm', institution_id: mono.id });
    const atIbkr = addCommission(services, { type: 'broker', institution_id: ibkr.id });
    const atAlfa = addCommission(services, { type: 'banking', institution_id: alfa.id });
    const none = addCommission(services);
    return { services, atMono, atIbkr, atAlfa, none };
  }

  it('commissions listed carry the name and the kind of their institution, and none without one', () => {
    const { services, atMono, atIbkr, none } = setup();
    for (const options of [{}, { currency: 'EUR' }]) {
      const byId = new Map(services.commissions.list(options).items.map((row) => [row.id, row]));
      expect(byId.get(atMono.id)).toMatchObject({ institution_name: 'Monobank', institution_kind: 'bank' });
      expect(byId.get(atIbkr.id)).toMatchObject({
        institution_name: 'Interactive Brokers',
        institution_kind: 'broker',
      });
      expect(byId.get(none.id)).not.toHaveProperty('institution_name');
    }
  });

  it('sorting by institution orders commissions by the name of the institution, with a currency chosen and without one', () => {
    const { services, atMono, atIbkr, atAlfa, none } = setup();
    for (const options of [{}, { currency: 'EUR' }]) {
      const sorted = services.commissions
        .list({ ...options, sortBy: 'institution_id', sortOrder: 'asc' })
        .items.map((row) => row.id);
      expect(sorted.filter((id) => id !== none.id)).toEqual([atAlfa.id, atIbkr.id, atMono.id]);
    }
  });
});

describe('CommissionService.batchValues', () => {
  it('answers the type and the investment flag the commissions share, and null where they differ', () => {
    const services = newCommissionServices();
    const atm = addCommission(services, { type: 'atm', investment: true });
    const banking = addCommission(services, { type: 'banking', investment: true });
    const broker = addCommission(services, { type: 'broker' });
    expect(unwrap(services.commissions.batchValues([atm.id, banking.id]))).toMatchObject({
      type: null,
      investment: true,
    });
    expect(unwrap(services.commissions.batchValues([broker.id]))).toMatchObject({ type: 'broker', investment: true });
    const plain = addCommission(services, { type: 'atm' });
    expect(unwrap(services.commissions.batchValues([atm.id, plain.id]))).toMatchObject({
      type: 'atm',
      investment: null,
    });
  });

  it('answers the institution the commissions share, and null where they differ or have none', () => {
    const services = newCommissionServices();
    const bank = unwrap(services.institutions.create({ name: 'Monobank', kind: 'bank' }));
    const a = addCommission(services, { type: 'atm', institution_id: bank.id });
    const b = addCommission(services, { type: 'banking', institution_id: bank.id });
    const none = addCommission(services, { type: 'atm' });
    expect(unwrap(services.commissions.batchValues([a.id, b.id]))).toMatchObject({ institution_id: bank.id });
    expect(unwrap(services.commissions.batchValues([a.id, none.id]))).toMatchObject({ institution_id: null });
  });
});

describe('CommissionService Institutions filter', () => {
  it('keeps the commissions of the chosen institutions; its options are the institutions of every commission', () => {
    const services = newCommissionServices();
    const mono = unwrap(services.institutions.create({ name: 'Monobank', kind: 'bank' }));
    const alfa = unwrap(services.institutions.create({ name: 'Alfa', kind: 'bank' }));
    unwrap(services.institutions.create({ name: 'Unused', kind: 'bank' }));
    const atMono = addCommission(services, { type: 'atm', institution_id: mono.id });
    const atAlfa = addCommission(services, { type: 'atm', institution_id: alfa.id });
    const none = addCommission(services);
    const ids = (filter: object) =>
      services.commissions
        .list(filter)
        .items.map((row) => row.id)
        .sort();
    expect(ids({ institution_id: [mono.id] })).toEqual([atMono.id]);
    expect(ids({ institution_id: [mono.id, alfa.id] })).toEqual([atMono.id, atAlfa.id].sort());
    expect(ids({ institution_id: [] })).toEqual([atMono.id, atAlfa.id, none.id].sort());
    expect(services.commissions.options('institution_id').sort()).toEqual([String(mono.id), String(alfa.id)].sort());
  });
});

describe('CommissionService record', () => {
  /** Services with an income and a transfer of one side to charge a commission on. */
  function setup() {
    const services = newCommissionServices();
    const category = unwrap(services.incomeCategories.create({ name: 'Salary' }));
    const income = unwrap(services.incomes.create({ ...BASE, original_amount: 500, category_id: category.id }));
    const cash = services.institutions.choices(['cash'])[0];
    const account = unwrap(services.accounts.create({ institution_id: cash.id, name: 'Wallet' }));
    const transfer = unwrap(
      services.transfers.create({
        from_account_id: account.id,
        sent_date: '2026-03-09',
        sent_amount: 40,
        sent_currency: 'USD',
      }),
    );
    return { services, income, transfer, account };
  }

  it('create and update take the record; two records are rejected, and so is an id of no record', () => {
    const { services, income, transfer } = setup();
    const created = unwrap(services.commissions.create({ ...BASE, type: 'atm', income_id: income.id }));
    expect(created).toMatchObject({ income_id: income.id, transfer_id: null, type: 'atm', original_amount: 10 });
    const moved = unwrap(services.commissions.update(created.id, { income_id: null, transfer_id: transfer.id }));
    expect(moved).toMatchObject({ income_id: null, transfer_id: transfer.id, type: 'atm', original_amount: 10 });
    expect(services.commissions.update(created.id, { income_id: income.id })).toEqual({
      ok: false,
      issues: [{ field: 'transfer_id', message: 'A commission is linked to one record' }],
    });
    expect(services.commissions.create({ ...BASE, income_id: income.id, dividend_id: 1 })).toEqual({
      ok: false,
      issues: [{ field: 'dividend_id', message: 'A commission is linked to one record' }],
    });
    expect(services.commissions.create({ ...BASE, investment_id: 77 })).toEqual({
      ok: false,
      issues: [{ field: 'investment_id', message: 'Not found id=77' }],
    });
    expect(unwrap(services.commissions.update(created.id, { transfer_id: null }))).toMatchObject({
      transfer_id: null,
    });
  });

  it('linked lists the commissions with a record or without one, and every row has its record', () => {
    const { services, income, transfer, account } = setup();
    const free = addCommission(services);
    const ofIncome = addCommission(services, { income_id: income.id });
    const ofTransfer = addCommission(services, { transfer_id: transfer.id });
    const ids = (filter: object) =>
      services.commissions
        .list(filter)
        .items.map((row) => row.id)
        .sort();
    expect(ids({ linked: true })).toEqual([ofIncome.id, ofTransfer.id]);
    expect(ids({ linked: false })).toEqual([free.id]);
    expect(ids({})).toEqual([free.id, ofIncome.id, ofTransfer.id]);
    expect(ids({ linked: true, currency: 'EUR' })).toEqual([ofIncome.id, ofTransfer.id]);
    const records = new Map(services.commissions.list().items.map((row) => [row.id, row.record]));
    expect(records.get(free.id)).toBeNull();
    expect(records.get(ofIncome.id)).toEqual({
      table: 'incomes',
      id: income.id,
      label: 'Salary',
      parts: [{ date: '2026-03-10', amount: 500, currency: 'EUR' }],
    });
    expect(records.get(ofTransfer.id)).toEqual({
      table: 'transfers',
      id: transfer.id,
      label: services.accounts.choices().find((choice) => choice.id === account.id)!.label,
      parts: [{ date: '2026-03-09', amount: 40, currency: 'USD' }],
    });
  });
});
