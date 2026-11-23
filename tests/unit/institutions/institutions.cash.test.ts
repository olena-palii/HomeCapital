import { describe, it, expect } from 'vitest';
import { CASH_INSTITUTION_ID } from '@services';
import { unwrap } from '../helpers';
import { newServices } from './helpers';

const IMMUTABLE = 'Cash is an immutable built-in institution';
const BUILT_IN_NAME = 'Cash is a built-in institution name';

describe('InstitutionService — Cash', () => {
  it('has id 0, is not listed, matched, exported, or counted, and cannot be updated or deleted', () => {
    const { institutions } = newServices();
    const mono = unwrap(institutions.create({ name: 'Monobank', kind: 'bank' }));

    expect(CASH_INSTITUTION_ID).toBe(0);
    expect(institutions.get(CASH_INSTITUTION_ID)).toMatchObject({ name: 'Cash', kind: 'cash', code: null });
    expect(institutions.list().items.map((i) => i.name)).toEqual(['Monobank']);
    expect(institutions.list().total).toBe(1);
    expect(institutions.list({ search: 'cash' }).items).toEqual([]);
    expect(unwrap(institutions.export({}, ['name']))).toEqual([['name'], ['Monobank']]);
    expect(unwrap(institutions.export([CASH_INSTITUTION_ID, mono.id], ['name']))).toEqual([['name'], ['Monobank']]);
    expect(institutions.update(CASH_INSTITUTION_ID, { name: 'Wallet' })).toEqual({
      ok: false,
      issues: [{ message: IMMUTABLE }],
    });
    expect(institutions.delete(CASH_INSTITUTION_ID)).toEqual({ ok: false, issues: [{ message: IMMUTABLE }] });
    expect(unwrap(institutions.batchDelete([CASH_INSTITUTION_ID, mono.id]))).toEqual({
      deleted: 1,
      failed: 0,
      errors: [],
    });
    expect(institutions.get(CASH_INSTITUTION_ID)).toMatchObject({ name: 'Cash' });
  });

  it('no institution can take the name Cash', () => {
    const { institutions } = newServices();
    expect(institutions.create({ name: ' cash ', kind: 'bank' })).toEqual({
      ok: false,
      issues: [{ field: 'name', message: BUILT_IN_NAME }],
    });
    const mono = unwrap(institutions.create({ name: 'Monobank', kind: 'bank' }));
    expect(institutions.update(mono.id, { name: 'Cash' })).toEqual({
      ok: false,
      issues: [{ field: 'name', message: BUILT_IN_NAME }],
    });
    const imported = institutions.import([
      ['name', 'kind'],
      ['Cash', 'bank'],
    ]);
    expect([imported.imported, imported.duplicates, imported.failed]).toEqual([0, 1, 0]);
  });
});

describe('InstitutionService.choices', () => {
  it('lists Cash first, then the others A→Z', () => {
    const { institutions } = newServices();
    for (const [name, kind, code] of [
      ['Privatbank', 'bank'],
      ['interactive Brokers', 'broker', 'IBKR'],
      ['Monobank', 'bank'],
    ])
      unwrap(institutions.create({ name, kind, code }));
    expect(institutions.choices().map((i) => i.name)).toEqual([
      'Cash',
      'interactive Brokers',
      'Monobank',
      'Privatbank',
    ]);
  });

  it('lists only the institutions of the given kinds', () => {
    const { institutions } = newServices();
    unwrap(institutions.create({ name: 'Monobank', kind: 'bank' }));
    unwrap(institutions.create({ name: 'XTB', code: 'XTB', kind: 'broker' }));
    unwrap(institutions.create({ name: 'Interactive Brokers', code: 'IBKR', kind: 'broker' }));
    expect(institutions.choices(['broker']).map((i) => i.name)).toEqual(['Interactive Brokers', 'XTB']);
  });
});
