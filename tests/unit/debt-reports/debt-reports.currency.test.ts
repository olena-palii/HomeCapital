import { describe, it, expect } from 'vitest';
import { addDebt, addRate, debtReportSetup, unwrap, YEAR } from './helpers';

describe('DebtReportService currencies', () => {
  it('gives rests at the rate of their day, repayments at the rate of their date, and To repay at the rate of the Start; one without a rate counts as 0 and is named in Unconverted', () => {
    const { services, reports, tx, open, repaid } = debtReportSetup();
    for (const [date, rate] of [
      ['2024-12-31', 0.95],
      ['2025-02-01', 0.9],
      ['2025-06-01', 0.85],
      ['2025-12-31', 0.8],
    ] as const)
      addRate(services, date, 'USD', 'EUR', rate);
    const loan = open(tx({ date: '2025-02-01', amount: 1000, currency: 'USD', description: 'Loan' }), {
      direction: 'borrowed',
    });
    repaid(loan, '2025-06-01', 400, 'USD');
    addDebt(services, { name: 'Old', direction: 'borrowed', currency: 'USD', amount: 200, start: '2024-06-01' });
    addDebt(services, { name: 'Pounds', direction: 'borrowed', currency: 'GBP', amount: 300, start: '2025-03-01' });

    const summary = unwrap(reports.summary(YEAR));
    expect(summary.progress.borrowed).toMatchObject({ repaid: 340, left: 480 + 160, from_before: 190, new: 900 });
    expect(summary.you_owe).toBe(services.capitalReports.on(YEAR.to, 'EUR').totals.debts);
    expect(summary.unconverted).toEqual({ count: 1, currencies: ['GBP'] });
  });
});
