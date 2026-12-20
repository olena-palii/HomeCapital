import { describe, it, expect } from 'vitest';
import { newTaxFeeReportServices, unwrap } from './helpers';

const RANGE = { currency: 'EUR', from: 2023, to: 2025 };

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
        growth_percent: 100,
        points: [
          { year: 2023, amount: 100, partial: false },
          { year: 2024, amount: 40, partial: false },
          { year: 2025, amount: 200, partial: false },
        ],
      },
      {
        key: 'tax:tax',
        total: 240,
        growth_percent: 40,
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

  it('the growth of a row is from its first whole year above 0 to the latest whole year, and none without two such years; the current year is partial', () => {
    const { reports, tax, commission } = newTaxFeeReportServices();
    tax(100, { type: 'tax', date: '2023-03-10' });
    tax(120, { type: 'tax', date: '2024-03-10' });
    tax(30, { type: 'tax', date: '2025-01-10' });
    const socialInOneWholeYearOnly = 50;
    tax(socialInOneWholeYearOnly, { type: 'social', date: '2024-05-01' });
    tax(80, { type: 'social', date: '2025-01-15' });
    const commissionsOnlyIn2023 = { type: 'banking', date: '2023-06-01' };
    commission(10, commissionsOnlyIn2023);

    const result = unwrap(reports.trends({ ...RANGE, current_period: { from: '2025-01-01', to: '2025-02-15' } }));
    const byKey = new Map(result.rows.map((row) => [row.key, row]));

    const growth = (from: number, to: number) => ((to - from) / from) * 100;
    expect(byKey.get('taxes')?.growth_percent).toBe(growth(100, 120 + 50));
    expect(byKey.get('taxes')?.points[2]).toEqual({ year: 2025, amount: 110, partial: true });
    expect(byKey.get('tax:tax')?.growth_percent).toBe(growth(100, 120));
    expect(byKey.get('tax:social')?.growth_percent).toBeNull();
    expect(byKey.get('commissions')?.growth_percent, 'the latest whole year 2024 is 0').toBe(growth(10, 0));
    expect(byKey.get('hidden_fees')?.growth_percent).toBeNull();
  });
});
