import { describe, it, expect } from 'vitest';
import type { BalanceField } from '@services';
import { unwrap } from '../helpers';
import { addBalance, addRate, newBalanceServices } from './helpers';

const COLUMNS = [
  'date',
  'name',
  'original_amount',
  'original_currency',
  'amount',
  'currency',
  'cash',
  'description',
] as BalanceField[];

describe('BalanceService.export', () => {
  it('exports a balance with its converted amount and Cash as Yes', () => {
    const services = newBalanceServices();
    addRate(services, '2026-03-10', 'USD', 'EUR', 0.5);
    addBalance(services, { name: 'Wallet', original_amount: 30, original_currency: 'USD', cash: true });
    expect(unwrap(services.balances.export({ currency: 'EUR' }, COLUMNS))).toEqual([
      COLUMNS,
      ['2026-03-10', 'Wallet', '30', 'USD', '15', 'EUR', 'Yes', ''],
    ]);
  });
});
