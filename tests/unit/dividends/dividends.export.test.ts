import { describe, it, expect } from 'vitest';
import { unwrap } from '../helpers';
import { newDividendServices, addDividend } from './helpers';

describe('DividendService.export', () => {
  it('exports a dividend with its broker and stock', () => {
    const services = newDividendServices();
    addDividend(services, { original_amount: 12.5, description: 'Q1' });
    expect(
      unwrap(services.dividends.export({ currency: 'EUR' }, ['date', 'broker', 'stock', 'amount', 'description'])),
    ).toEqual([
      ['date', 'broker', 'stock', 'amount', 'description'],
      ['2026-03-10', 'IBKR', 'AAPL', '12.5', 'Q1'],
    ]);
  });
});
