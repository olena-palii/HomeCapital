import { describe, it, expect } from 'vitest';
import type { CommissionField } from '@services';
import { unwrap } from '../helpers';
import { newCommissionServices, addCommission } from './helpers';

const COLUMNS = [
  'date',
  'original_amount',
  'original_currency',
  'amount',
  'currency',
  'type',
  'description',
] as CommissionField[];

describe('CommissionService.export', () => {
  it('exports commissions newest first with their type and description', () => {
    const services = newCommissionServices();
    addCommission(services, { type: 'atm', description: 'Cash' });
    addCommission(services, { date: '2026-03-11', original_amount: 5.5 });
    expect(unwrap(services.commissions.export({ currency: 'EUR' }, COLUMNS))).toEqual([
      COLUMNS,
      ['2026-03-11', '5.5', 'EUR', '5.5', 'EUR', 'unknown', ''],
      ['2026-03-10', '10', 'EUR', '10', 'EUR', 'atm', 'Cash'],
    ]);
  });
});
