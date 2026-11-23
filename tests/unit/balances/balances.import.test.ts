import { describe, it, expect } from 'vitest';
import { CASH_INSTITUTION_ID } from '@services';
import { unwrap } from '../helpers';
import { newBalanceServices } from './helpers';

/** An import file of balances of 2026-03-10 of 10 EUR, one per institution cell. */
const importOf = (...institutions: string[]) => [
  ['date', 'institution', 'original_amount', 'original_currency', 'account_type'],
  ...institutions.map((institution) => ['2026-03-10', institution, '10', 'EUR', 'Card']),
];

describe('BalanceService.import', () => {
  it('finds the institution by name or code; an unknown one is created as a bank; a blank cell is Cash', () => {
    const services = newBalanceServices();
    const xtb = unwrap(services.institutions.create({ name: 'XTB Broker', code: 'XTB', kind: 'broker' }));
    const result = services.balances.import(importOf('xtb broker', 'xtb', 'Revolut', ''));
    expect([result.imported, result.failed]).toEqual([4, 0]);
    const revolut = services.institutions.find('Revolut');
    expect(revolut).toMatchObject({ name: 'Revolut', kind: 'bank', origin: 'imported' });
    expect(services.balances.list({ sortBy: 'id', sortOrder: 'asc' }).items.map((b) => b.institution_id)).toEqual([
      xtb.id,
      xtb.id,
      revolut!.id,
      CASH_INSTITUTION_ID,
    ]);
    expect(services.balances.list().items.every((b) => b.account_type === 'card')).toBe(true);
  });

  it('importing the same file twice adds nothing the second time', () => {
    const services = newBalanceServices();
    const file = importOf('Revolut', 'Revolut', '');
    expect(services.balances.import(file).imported).toBe(3);
    const second = services.balances.import(file);
    expect([second.imported, second.duplicates]).toEqual([0, 3]);
    expect(services.institutions.list().total).toBe(1);
  });
});
