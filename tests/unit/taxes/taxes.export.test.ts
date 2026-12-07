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
      ['2026-03-10', '80', 'UA', 'Social', '40'],
    ]);
  });

  it('import reads the column base, and a file without it gives unknown', () => {
    const { taxes } = newTaxServices();
    const header = ['date', 'original_amount', 'original_currency', 'base'];
    const result = taxes.import([header, ['2026-03-10', '10', 'EUR', 'Investments'], ['2026-03-11', '10', 'EUR', '']]);
    expect([result.imported, result.failed]).toEqual([2, 0]);
    expect(taxes.import([header.slice(0, 3), ['2026-03-12', '10', 'EUR']]).imported).toBe(1);
    const bases = taxes.list({ sortBy: 'date', sortOrder: 'asc' }).items.map((tax) => tax.base);
    expect(bases).toEqual(['investments', 'unknown', 'unknown']);
  });

  it('export writes base', () => {
    const { taxes } = newTaxServices();
    unwrap(taxes.create({ date: '2026-03-10', original_amount: 10, original_currency: 'EUR', base: 'dividends' }));
    const columns = ['date', 'type', 'base'] as TaxField[];
    expect(unwrap(taxes.export({}, columns))).toEqual([columns, ['2026-03-10', 'Unknown', 'Dividends']]);
  });
});
