import { describe, it, expect } from 'vitest';
import type { BalanceField } from '@services';
import { unwrap } from '../helpers';
import { addBalance, addBank, addRate, newBalanceServices } from './helpers';

const COLUMNS = [
  'date',
  'institution',
  'original_amount',
  'original_currency',
  'amount',
  'currency',
  'account_type',
  'last_four',
  'description',
] as BalanceField[];

describe('BalanceService.export', () => {
  it('exports a balance with its institution and converted amount', () => {
    const services = newBalanceServices();
    addRate(services, '2026-03-10', 'USD', 'EUR', 0.5);
    const mono = addBank(services, 'Monobank');
    addBalance(services, {
      institution_id: mono.id,
      original_amount: 30,
      original_currency: 'USD',
      account_type: 'card',
      last_four: '1234',
    });
    expect(unwrap(services.balances.export({ currency: 'EUR' }, COLUMNS))).toEqual([
      COLUMNS,
      ['2026-03-10', 'Monobank', '30', 'USD', '15', 'EUR', 'card', '1234', ''],
    ]);
  });
});
