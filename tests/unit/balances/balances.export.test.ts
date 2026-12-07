import { describe, it, expect } from 'vitest';
import type { BalanceField } from '@services';
import { unwrap } from '../helpers';
import { addAccount, addBalance, addBank, addRate, newBalanceServices } from './helpers';

const COLUMNS = [
  'date',
  'institution',
  'account',
  'account_number',
  'original_amount',
  'original_currency',
  'amount',
  'currency',
  'description',
] as BalanceField[];

describe('BalanceService.export', () => {
  it('exports a balance with its institution, the name and number of its account, and its converted amount', () => {
    const services = newBalanceServices();
    addRate(services, '2026-03-10', 'USD', 'EUR', 0.5);
    const mono = addBank(services, 'Monobank');
    const black = addAccount(services, { institution_id: mono.id, name: 'Black', account_number: '26201234' });
    addBalance(services, { account_id: black.id, original_amount: 30, original_currency: 'USD' });
    expect(unwrap(services.balances.export({ currency: 'EUR' }, COLUMNS))).toEqual([
      COLUMNS,
      ['2026-03-10', 'Monobank', 'Black', '26201234', '30', 'USD', '15', 'EUR', ''],
    ]);
    expect(unwrap(services.balances.export({}, COLUMNS.slice(0, 4)))).toEqual([
      COLUMNS.slice(0, 4),
      ['2026-03-10', 'Monobank', 'Black', '26201234'],
    ]);
  });
});
