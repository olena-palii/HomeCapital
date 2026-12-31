import { describe, it, expect } from 'vitest';
import { newTaxFeeReportServices, unwrap } from './helpers';

const RANGE = { currency: 'EUR', from: 2023, to: 2025, selected_year: 2025 };

describe('TaxFeeReportService.trends', () => {
  it('the trends have a row of all the taxes, a row per tax type with something in the range, the commissions, and the hidden fees, each with a point per year, oldest first', () => {
    const { reports, tax, commission, transfer, black } = newTaxFeeReportServices();
    tax(100, { type: 'tax', date: '2023-03-10' });
    tax(140, { type: 'tax', date: '2025-03-10' });
    tax(40, { type: 'social', date: '2024-04-10' });
    tax(60, { type: 'social', date: '2025-04-10' });
    const militaryInPlnWithoutRateMakesNoRow = { type: 'military', original_currency: 'PLN', date: '2024-05-01' };
    tax(80, militaryInPlnWithoutRateMakesNoRow);
    commission(10, { type: 'banking', account_id: black.id, date: '2023-02-01' });
    commission(20, { type: 'broker', date: '2025-06-01' });
    const sent = 100;
    transfer(sent - 5, { sent_date: '2024-07-01', received_date: '2024-07-01' });
    transfer(sent - 10, { sent_date: '2025-07-01', received_date: '2025-07-01' });

    const result = unwrap(reports.trends(RANGE));
    expect(result.rows).toEqual([
      {
        key: 'taxes',
        total: 340,
        growth_percent: 400,
        points: [
          { year: 2023, amount: 100, partial: false },
          { year: 2024, amount: 40, partial: false },
          { year: 2025, amount: 200, partial: false },
        ],
      },
      {
        key: 'tax:tax',
        total: 240,
        growth_percent: 100,
        points: [
          { year: 2023, amount: 100, partial: false },
          { year: 2024, amount: 0, partial: false },
          { year: 2025, amount: 140, partial: false },
        ],
      },
      {
        key: 'tax:social',
        total: 100,
        growth_percent: 50,
        points: [
          { year: 2023, amount: 0, partial: false },
          { year: 2024, amount: 40, partial: false },
          { year: 2025, amount: 60, partial: false },
        ],
      },
      {
        key: 'commissions',
        total: 30,
        growth_percent: 100,
        points: [
          { year: 2023, amount: 10, partial: false },
          { year: 2024, amount: 0, partial: false },
          { year: 2025, amount: 20, partial: false },
        ],
      },
      {
        key: 'hidden_fees',
        total: 15,
        growth_percent: 100,
        points: [
          { year: 2023, amount: 0, partial: false },
          { year: 2024, amount: 5, partial: false },
          { year: 2025, amount: 10, partial: false },
        ],
      },
    ]);
  });

  it('the growth of a row compares the selected year with the year before, the year in progress too', () => {
    const { reports, tax, commission } = newTaxFeeReportServices();
    tax(100, { type: 'tax', date: '2023-03-10' });
    tax(120, { type: 'tax', date: '2024-03-10' });
    tax(30, { type: 'tax', date: '2025-01-10' });
    tax(50, { type: 'social', date: '2024-05-01' });
    tax(80, { type: 'social', date: '2025-01-15' });
    commission(10, { type: 'banking', date: '2023-06-01' });
    const growthOf = (selected_year: number) => {
      const result = unwrap(
        reports.trends({ ...RANGE, selected_year, current_period: { from: '2025-01-01', to: '2025-02-15' } }),
      );
      return Object.fromEntries(result.rows.map((row) => [row.key, row.growth_percent]));
    };

    expect(growthOf(2024)).toEqual({
      taxes: 70,
      'tax:tax': 20,
      'tax:social': 100,
      commissions: -100,
      hidden_fees: null,
    });
    expect(growthOf(2025)['tax:tax']).toBe(-75);
    expect(growthOf(2025)['tax:social']).toBe(60);
    expect(Object.values(growthOf(2023))).toEqual(Array(5).fill(null));
  });
});
