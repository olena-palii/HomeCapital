import { describe, it, expect } from 'vitest';
import { newDividendServices, institutionId } from './helpers';

describe('DividendService reasons', () => {
  it('a dividend created with no stock at all is answered as one with an empty ticker: Stock is required', () => {
    const services = newDividendServices();
    const result = services.dividends.create({
      date: '2026-03-10',
      broker_id: institutionId(services),
      original_amount: 10,
      original_currency: 'EUR',
    });
    expect(result).toMatchObject({ ok: false, issues: [{ field: 'stock', message: 'Stock is required' }] });
  });
});
