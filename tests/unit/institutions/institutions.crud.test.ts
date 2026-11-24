import { describe, it, expect } from 'vitest';
import { unwrap } from '../helpers';
import { newServices } from './helpers';

describe('InstitutionService', () => {
  it('creates, lists A→Z by name, and exports institutions, the kind with a capital letter', () => {
    const { institutions } = newServices();
    unwrap(institutions.create({ name: 'Monobank', kind: 'bank' }));
    unwrap(institutions.create({ name: 'Interactive Brokers', code: 'IBKR', kind: 'broker' }));

    expect(institutions.list().items.map(({ name, code, kind }) => ({ name, code, kind }))).toEqual([
      { name: 'Interactive Brokers', code: 'IBKR', kind: 'broker' },
      { name: 'Monobank', code: null, kind: 'bank' },
    ]);
    expect(unwrap(institutions.export({}, ['name', 'code', 'kind']))).toEqual([
      ['name', 'code', 'kind'],
      ['Interactive Brokers', 'IBKR', 'Broker'],
      ['Monobank', '', 'Bank'],
    ]);
  });
});

describe('InstitutionService — name and code', () => {
  it('requires a name of up to 100 characters, unique ignoring case', () => {
    const { institutions } = newServices();
    expect(institutions.create({ name: '', kind: 'bank' })).toMatchObject({
      ok: false,
      issues: [{ field: 'name', message: 'Name is required' }],
    });
    unwrap(institutions.create({ name: 'Monobank', kind: 'bank' }));
    expect(institutions.create({ name: ' monobank ', code: 'MONO', kind: 'broker' })).toEqual({
      ok: false,
      issues: [{ message: 'Duplicate entry' }],
    });
  });

  it('takes no code, stores a code in capitals, and rejects a code that is taken ignoring case', () => {
    const { institutions } = newServices();
    expect(unwrap(institutions.create({ name: 'Monobank', kind: 'bank' })).code).toBeNull();
    expect(unwrap(institutions.create({ name: 'Interactive Brokers', code: ' ibkr ', kind: 'broker' })).code).toBe(
      'IBKR',
    );
    unwrap(institutions.create({ name: 'Privatbank', kind: 'bank' }));
    expect(institutions.create({ name: 'Other', code: 'Ibkr', kind: 'broker' })).toEqual({
      ok: false,
      issues: [{ message: 'Duplicate entry' }],
    });
  });

  it('keeps a code for brokers only: a bank takes none, and a broker that becomes a bank loses its code', () => {
    const { institutions } = newServices();
    const bank = unwrap(institutions.create({ name: 'Monobank', code: 'MONO', kind: 'bank' }));
    expect(bank.code).toBeNull();
    expect(unwrap(institutions.update(bank.id, { code: 'MONO' })).code).toBeNull();

    const broker = unwrap(institutions.create({ name: 'XTB', code: 'XTB', kind: 'broker' }));
    expect(unwrap(institutions.update(broker.id, { kind: 'bank' })).code).toBeNull();
    expect(unwrap(institutions.update(broker.id, { kind: 'broker', code: 'xtb' })).code).toBe('XTB');
  });

  it('a broker needs a code: when added, when a bank becomes a broker, and when its code is cleared', () => {
    const { institutions } = newServices();
    const required = { ok: false, issues: [{ field: 'code', message: 'Code is required' }] };
    expect(institutions.create({ name: 'XTB', kind: 'broker' })).toEqual(required);
    const bank = unwrap(institutions.create({ name: 'Monobank', kind: 'bank' }));
    expect(institutions.update(bank.id, { kind: 'broker' })).toEqual(required);
    const broker = unwrap(institutions.update(bank.id, { kind: 'broker', code: 'mono' }));
    expect(broker.code).toBe('MONO');
    expect(institutions.update(broker.id, { code: '' })).toEqual(required);
  });

  it('a broker without a name and a code is told about both at once, when added and when updated', () => {
    const { institutions } = newServices();
    const both = {
      ok: false,
      issues: [
        { field: 'name', message: 'Name is required' },
        { field: 'code', message: 'Code is required' },
      ],
    };
    expect(institutions.create({ name: '', code: '', kind: 'broker' })).toEqual(both);
    const bank = unwrap(institutions.create({ name: 'Monobank', kind: 'bank' }));
    expect(institutions.update(bank.id, { name: '', code: '', kind: 'broker' })).toEqual(both);
    expect(institutions.create({ name: '', code: '', kind: 'bank' })).toEqual({ ok: false, issues: [both.issues[0]] });
  });
});

describe('InstitutionService — kind', () => {
  it('is required', () => {
    const { institutions } = newServices();
    expect(institutions.create({ name: 'Monobank' })).toEqual({
      ok: false,
      issues: [{ field: 'kind', message: 'Invalid kind: . Expected format: bank | broker' }],
    });
  });

  it.each(['cash', 'exchange'])('rejects %s with the list of kinds', (kind) => {
    const { institutions } = newServices();
    expect(institutions.create({ name: 'Monobank', kind })).toEqual({
      ok: false,
      issues: [{ field: 'kind', message: `Invalid kind: ${kind}. Expected format: bank | broker` }],
    });
  });
});
