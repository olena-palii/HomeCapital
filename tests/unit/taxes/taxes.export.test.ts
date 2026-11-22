import { describe, it, expect } from 'vitest';
import type { TaxField } from '@services';
import { unwrap } from '../helpers';
import { newTaxServices } from './helpers';

const COLUMNS = ['date', 'original_amount', 'country', 'type', 'amount'] as TaxField[];

describe('TaxService.export', () => {
  it('exports a tax with its country, type, and converted amount', () => {
    const { taxes, rates } = newTaxServices();
    unwrap(rates.create({ date: '2026-03-10', from_currency: 'USD', to_currency: 'EUR', rate: 0.5 }));
    unwrap(
      taxes.create({
        date: '2026-03-10',
        original_amount: 80,
        original_currency: 'USD',
        country: 'UA',
        type: 'social',
        description: 'Contribution',
      }),
    );
    expect(unwrap(taxes.export({ currency: 'EUR' }, COLUMNS))).toEqual([
      COLUMNS,
      ['2026-03-10', '80', 'UA', 'social', '40'],
    ]);
  });
});
