import { describe, it, expect } from 'vitest';
import { newTaxFeeReportServices, unwrap, YEAR } from './helpers';

const NO_TAXES = { tax: 0, social: 0, medical: 0, military: 0, unknown: 0 };

describe('TaxFeeReportService.monthlyTimeline', () => {
  it('the timeline always has 12 months, each with its taxes by type, direct and withheld, commissions, and hidden fees, a hidden fee in the month it was received', () => {
    const { reports, tax, commission, transfer, black } = newTaxFeeReportServices();
    tax(100, { date: '2025-01-10', type: 'tax' });
    tax(40, { date: '2025-01-20', type: 'social', withheld: true, account_id: black.id });
    commission(15, { date: '2025-03-05', type: 'banking', account_id: black.id });
    transfer(93, { sent_date: '2025-03-30', received_date: '2025-04-02' });
    const { points } = unwrap(reports.monthlyTimeline(YEAR));
    expect(points).toHaveLength(12);
    expect(points[0]).toEqual({
      month: 1,
      taxes: 140,
      by_tax_type: { ...NO_TAXES, tax: 100, social: 40 },
      direct: 100,
      withheld: 40,
      commissions: 0,
      hidden_fees: 0,
      partial: false,
      future: false,
    });
    expect(points.map((point) => [point.commissions, point.hidden_fees])).toEqual([
      [0, 0],
      [0, 0],
      [15, 0],
      [0, 7],
      ...Array.from({ length: 8 }, () => [0, 0]),
    ]);
    expect(points[11]).toMatchObject({ month: 12, taxes: 0, by_tax_type: NO_TAXES });
  });

  it('a month the period cuts is partial and a month after it is still to come; the average burden is of the whole months', () => {
    const { reports, tax, commission, black } = newTaxFeeReportServices();
    tax(100, { date: '2025-01-10' });
    commission(20, { date: '2025-02-10', type: 'banking', account_id: black.id });
    tax(300, { date: '2025-03-10' });
    const timeline = unwrap(reports.monthlyTimeline({ ...YEAR, to: '2025-03-15' }));
    expect(timeline.points.map(({ month, partial, future }) => [month, partial, future]).slice(0, 4)).toEqual([
      [1, false, false],
      [2, false, false],
      [3, true, false],
      [4, false, true],
    ]);
    expect(timeline.average).toBe(60);
  });

  it('a period that crosses a year gives only the months of its first year', () => {
    const { reports, tax, commission, transfer, black } = newTaxFeeReportServices();
    tax(100, { date: '2024-07-10', type: 'tax' });
    tax(40, { date: '2025-01-10', type: 'social', withheld: true, account_id: black.id });
    commission(15, { date: '2025-02-05', type: 'banking', account_id: black.id });
    transfer(93, { sent_date: '2025-03-01', received_date: '2025-03-02' });
    const { points } = unwrap(reports.monthlyTimeline({ ...YEAR, from: '2024-06-01', to: '2025-03-05' }));
    expect(points.map(({ taxes, commissions, hidden_fees }) => [taxes, commissions, hidden_fees])).toEqual([
      ...Array.from({ length: 6 }, () => [0, 0, 0]),
      [100, 0, 0],
      ...Array.from({ length: 5 }, () => [0, 0, 0]),
    ]);
    expect(points[0]).toMatchObject({ by_tax_type: NO_TAXES, direct: 0, withheld: 0 });
  });
});
