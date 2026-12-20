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

    const trends = unwrap(reports.trends({ currency: 'EUR', from: 2022, to: 2024 }));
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

  it('computes growth from the first whole year above 0 to the latest whole year, and null without two such years; the current year is partial', () => {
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

    const trends = unwrap(
      reports.trends({
        currency: 'EUR',
        from: 2022,
        to: 2025,
        current_period: { from: '2025-01-01', to: '2025-03-15' },
      }),
    );
    const byKey = new Map(trends.rows.map((row) => [row.key, row]));
    const growthPercent = (from: number, to: number) => ((to - from) / from) * 100;
    const [marketValue2023, marketValue2024] = [10 * 120, 20 * 150];
    expect(byKey.get('market_value')?.growth_percent).toBeCloseTo(growthPercent(marketValue2023, marketValue2024));
    expect(byKey.get('cost_basis')?.growth_percent).toBeCloseTo(growthPercent(1000, 2000));
    const dividendsAbove0OnlyIn2024 = byKey.get('dividends');
    expect(dividendsAbove0OnlyIn2024?.growth_percent).toBeNull();
    expect(byKey.get('commissions')?.growth_percent).toBeCloseTo(growthPercent(2, 5));
    expect(byKey.get('market_value')?.points[3]).toEqual({ year: 2025, amount: 4000, partial: true });
    expect(byKey.get('dividends')?.points[3]).toEqual({ year: 2025, amount: 60, partial: true });
  });
});
