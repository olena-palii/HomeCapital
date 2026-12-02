import { describe, it, expect } from 'vitest';
import { newTaxFeeReportServices, unwrap, YEAR } from './helpers';

describe('TaxFeeReportService.taxesByCountry', () => {
  it('the taxes by country come largest first with share and count, the taxes without a country as one row', () => {
    const { reports, tax } = newTaxFeeReportServices();
    tax(300, { country: 'UA', type: 'tax' });
    tax(100, { country: 'UA', type: 'social' });
    tax(400, { country: 'US' });
    tax(150);
    tax(50, { type: 'medical' });
    const paid = tax(80, { country: 'PL' });
    tax(-100, { country: 'PL', refund_of_id: paid.id, date: '2025-07-01' });
    tax(30, { country: 'DE', date: '2024-05-01' });
    expect(unwrap(reports.taxesByCountry(YEAR))).toEqual([
      { country: 'UA', amount: 400, percent: 40, count: 2 },
      { country: 'US', amount: 400, percent: 40, count: 1 },
      { country: null, amount: 200, percent: 20, count: 2 },
      { country: 'PL', amount: -20, percent: null, count: 2 },
    ]);
  });
});
