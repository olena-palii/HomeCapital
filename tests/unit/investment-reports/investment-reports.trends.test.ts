import { describe, it, expect } from 'vitest';
import { investmentSetup, unwrap } from './helpers';

describe('InvestmentReportService.trends', () => {
  it('has the rows of market value, cost basis, dividends, and commissions, each with a point per year, oldest first', () => {
    const { reports, buy, dividend, commission, close, stock } = investmentSetup();
    const first = buy(10, 100, { date: '2023-05-10' });
    commission(2, { date: '2023-05-10', investment_id: first.id });
    buy(10, 100, { date: '2024-05-10' });
    dividend(40, { date: '2024-06-10' });
    commission(5, { date: '2024-06-10' });
    stock('VT', { currency: 'EUR' });
    close('VT', '2023-12-29', 120);
    close('VT', '2024-12-31', 150);

    const trends = unwrap(reports.trends({ currency: 'EUR', from: 2022, to: 2024, selected_year: 2024 }));
    expect(trends.rows.map((row) => row.key)).toEqual(['market_value', 'cost_basis', 'dividends', 'commissions']);
    expect(trends.rows[0].points).toEqual([
      { year: 2022, amount: 0, partial: false },
      { year: 2023, amount: 1200, partial: false },
      { year: 2024, amount: 3000, partial: false },
    ]);
    expect(trends.rows[1].points).toEqual([
      { year: 2022, amount: 0, partial: false },
      { year: 2023, amount: 1000, partial: false },
      { year: 2024, amount: 2000, partial: false },
    ]);
    expect(trends.rows[2].points).toEqual([
      { year: 2022, amount: 0, partial: false },
      { year: 2023, amount: 0, partial: false },
      { year: 2024, amount: 40, partial: false },
    ]);
    expect(trends.rows[3].points).toEqual([
      { year: 2022, amount: 0, partial: false },
      { year: 2023, amount: 2, partial: false },
      { year: 2024, amount: 5, partial: false },
    ]);
  });

  it('compares the selected year with the year before, without a percent for values after a year at 0', () => {
    const { reports, buy, dividend, commission, close, stock } = investmentSetup();
    const first = buy(10, 100, { date: '2023-05-10' });
    commission(2, { date: '2023-05-10', investment_id: first.id });
    buy(10, 100, { date: '2024-05-10' });
    dividend(40, { date: '2024-06-10' });
    commission(5, { date: '2024-06-10' });
    buy(5, 100, { date: '2025-02-10' });
    dividend(60, { date: '2025-02-15' });
    stock('VT', { currency: 'EUR' });
    close('VT', '2023-12-29', 120);
    close('VT', '2024-12-31', 150);
    close('VT', '2025-03-10', 160);
    const trendsOf = (selected_year: number) => {
      const trends = unwrap(
        reports.trends({
          currency: 'EUR',
          from: 2022,
          to: 2025,
          current_period: { from: '2025-01-01', to: '2025-03-15' },
          selected_year,
        }),
      );
      return new Map(trends.rows.map((row) => [row.key, row]));
    };
    const growthOf = (selected_year: number) =>
      Object.fromEntries([...trendsOf(selected_year)].map(([key, row]) => [key, row.growth_percent]));

    expect(growthOf(2024)).toEqual({
      market_value: 150,
      cost_basis: 100,
      dividends: 100,
      commissions: 150,
    });
    expect(growthOf(2025).market_value).toBeCloseTo(((4000 - 3000) / 3000) * 100);
    expect(growthOf(2025).dividends).toBe(50);
    expect(trendsOf(2025).get('market_value')?.points[3]).toEqual({ year: 2025, amount: 4000, partial: true });
    expect(growthOf(2023)).toEqual({
      market_value: null,
      cost_basis: null,
      dividends: null,
      commissions: 100,
    });
    expect(Object.values(growthOf(2022))).toEqual(Array(4).fill(null));
  });
});
