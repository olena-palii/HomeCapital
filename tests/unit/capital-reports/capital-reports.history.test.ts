import { describe, it, expect } from 'vitest';
import { capitalSetup, unwrap } from './helpers';

describe('CapitalReportService.history', () => {
  it('has one point per year of the range, oldest first, with the capital of its last day, the change of the net worth against the year before, and its runway', () => {
    const { reports, black, balance, buy, close, expense } = capitalSetup();
    balance(black.id, '2022-12-31', 1000);
    balance(black.id, '2023-12-31', 1500);
    buy(5, 100, { date: '2023-06-10' });
    close('VT', '2023-12-29', 100);
    close('VT', '2025-12-31', 200);
    balance(black.id, '2025-12-31', 2000);
    for (let month = 1; month <= 12; month += 1) expense(100, { date: `2025-${String(month).padStart(2, '0')}-15` });
    const points = unwrap(reports.history({ currency: 'EUR', from: 2023, to: 2025 }));
    expect(points.map((point) => point.year)).toEqual([2023, 2024, 2025]);
    expect(points[0]).toEqual({
      year: 2023,
      as_of: '2023-12-31',
      investments: 500,
      banks: 1500,
      cash: 0,
      liquid_before_taxes: 1500,
      taxes_due: 0,
      liquid_cash: 1500,
      debts: 0,
      net_worth: 2000,
      net_worth_yoy_percent: 100,
      monthly_expenses: 0,
      runway: { net_worth: null, liquid_cash: null },
      partial: false,
    });
    expect(points[1]).toMatchObject({ as_of: '2024-12-31', banks: 1500, net_worth: 2000, net_worth_yoy_percent: 0 });
    expect(points[2]).toMatchObject({
      as_of: '2025-12-31',
      investments: 1000,
      net_worth: 3000,
      net_worth_yoy_percent: 50,
      monthly_expenses: 100,
      runway: { net_worth: { total_months: 30 }, liquid_cash: { total_months: 20 } },
    });
  });

  it('the current year is partial and of the last day of the current period', () => {
    const { reports, black, balance, expense } = capitalSetup();
    balance(black.id, '2024-12-31', 2000);
    balance(black.id, '2025-03-10', 2400);
    balance(black.id, '2025-03-20', 9999);
    expense(1200, { date: '2024-03-15' });
    expense(9999, { date: '2025-03-01' });
    const points = unwrap(
      reports.history({
        currency: 'EUR',
        from: 2024,
        to: 2025,
        current_period: { from: '2025-01-01', to: '2025-03-15' },
      }),
    );
    expect(points[0]).toMatchObject({ year: 2024, as_of: '2024-12-31', net_worth: 2000, partial: false });
    expect(points[1]).toMatchObject({
      year: 2025,
      as_of: '2025-03-15',
      net_worth: 2400,
      net_worth_yoy_percent: 20,
      monthly_expenses: 100,
      runway: { net_worth: { total_months: 24 } },
      partial: true,
    });
  });
});
