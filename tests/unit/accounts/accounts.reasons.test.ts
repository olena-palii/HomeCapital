import { describe, it, expect } from 'vitest';
import { CASH_INSTITUTION_ID } from '@services';
import { addAccount, newServices } from './helpers';

const EUR = { date: '2023-06-01', amount: 1200, currency: 'EUR' };

describe('AccountService reasons', () => {
  it('a failed account write still checks its start balances against the currency the write asked for', () => {
    const services = newServices();
    const result = services.accounts.create({
      institution_id: CASH_INSTITUTION_ID,
      name: '',
      currency: 'CZK',
      start_balances: [EUR],
    });
    expect(result.ok).toBe(false);
    expect(result.ok ? [] : result.issues).toContainEqual({
      field: 'start_balances.0.currency',
      message: 'Start balance must be in CZK, the currency of its account',
    });
  });

  it('a failed update that names no currency checks its start balances against the stored currency', () => {
    const services = newServices();
    const safe = addAccount(services, { name: 'Safe', currency: 'CZK' });
    const result = services.accounts.update(safe.id, { name: '', start_balances: [EUR] });
    expect(result.ok ? [] : result.issues).toContainEqual({
      field: 'start_balances.0.currency',
      message: 'Start balance must be in CZK, the currency of its account',
    });
  });
});
