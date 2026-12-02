import { describe, it, expect } from 'vitest';
import { newTaxFeeReportServices } from './helpers';

describe('TaxFeeReportService.totalsBy', () => {
  it('splits a period by month and by year, a hidden fee by its received date, and adds up to totals', () => {
    const { reports, tax, commission, transfer, black } = newTaxFeeReportServices();
    tax(999, { date: '2024-11-30' });
    tax(100, { date: '2024-12-10' });
    const paid = tax(50, { date: '2025-01-10', withheld: true, account_id: black.id });
    tax(-20, { date: '2025-02-10', refund_of_id: paid.id });
    tax(5, { date: '2025-02-11', original_currency: 'GBP' });
    commission(7, { date: '2025-01-20', account_id: black.id });
    commission(3, { date: '2025-03-01', original_currency: 'CHF' });
    transfer(90, { sent_date: '2025-01-30', received_date: '2025-02-02' });
    transfer(9, {
      sent_date: '2025-03-05',
      received_date: '2025-03-05',
      sent_amount: 10,
      sent_currency: 'PLN',
      received_currency: 'PLN',
    });
    tax(999, { date: '2025-04-01' });
    const period = { from: '2024-12-01', to: '2025-03-31' };
    const months = reports.totalsBy(period, 'EUR', 'month');
    expect([...months.keys()]).toEqual(['2024-12', '2025-01', '2025-02', '2025-03']);
    expect(months.get('2025-01')).toEqual({
      taxes: 50,
      direct_taxes: 0,
      withheld_taxes: 50,
      commissions: 7,
      hidden_fees: 0,
      fees: 7,
      unconverted: { count: 0, currencies: [] },
    });
    expect(months.get('2025-02')).toMatchObject({
      taxes: -20,
      hidden_fees: 10,
      fees: 10,
      unconverted: { count: 1, currencies: ['GBP'] },
    });
    expect(months.get('2025-03')).toMatchObject({
      commissions: 0,
      hidden_fees: 0,
      unconverted: { count: 2, currencies: ['CHF', 'PLN'] },
    });
    const years = reports.totalsBy(period, 'EUR', 'year');
    expect([...years.keys()]).toEqual(['2024', '2025']);
    const totals = reports.totals(period, 'EUR');
    for (const split of [months, years]) {
      const parts = [...split.values()];
      const sum = (pick: (part: (typeof parts)[number]) => number) =>
        parts.reduce((total, part) => total + pick(part), 0);
      for (const key of ['taxes', 'direct_taxes', 'withheld_taxes', 'commissions', 'hidden_fees', 'fees'] as const)
        expect(sum((part) => part[key])).toBeCloseTo(totals[key]);
      expect(sum((part) => part.unconverted.count)).toBe(totals.unconverted.count);
    }
  });
});
