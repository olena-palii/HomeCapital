import { describe, it, expect } from 'vitest';
import { newCashFlowServices, unwrap } from './helpers';

describe('CashFlowReportService.trends', () => {
  it('has rows for gross income, taxes, fees, net savings, expenses, net invested, and liquid cash, each with a point per year oldest first', () => {
    const { reports, income, tax, commission, expense, buy } = newCashFlowServices();
    income(10000, { date: '2022-03-01' });
    tax(2000, { date: '2022-04-01' });
    commission(100, { date: '2022-04-15' });
    expense(4000, { date: '2022-05-01' });
    buy(1000, { date: '2022-06-01' });

    income(15000, { date: '2024-03-01' });
    tax(3000, { date: '2024-04-01' });
    commission(200, { date: '2024-04-15' });
    expense(5000, { date: '2024-05-01' });
    buy(2000, { date: '2024-06-01' });

    const trends = unwrap(reports.trends({ currency: 'EUR', from: 2022, to: 2024, selected_year: 2024 }));
    expect(trends.rows.map((row) => row.key)).toEqual([
      'gross_income',
      'taxes',
      'fees',
      'net_savings',
      'expenses',
      'net_invested',
      'liquid_cash',
    ]);

    const byKey = new Map(trends.rows.map((row) => [row.key, row]));
    expect(byKey.get('gross_income')?.points).toEqual([
      { year: 2022, amount: 10000, partial: false },
      { year: 2023, amount: 0, partial: false },
      { year: 2024, amount: 15000, partial: false },
    ]);
    expect(byKey.get('taxes')?.points.map((p) => p.amount)).toEqual([2000, 0, 3000]);
    expect(byKey.get('fees')?.points.map((p) => p.amount)).toEqual([100, 0, 200]);
    expect(byKey.get('net_savings')?.points.map((p) => p.amount)).toEqual([3900, 0, 6800]);
    expect(byKey.get('expenses')?.points.map((p) => p.amount)).toEqual([4000, 0, 5000]);
    expect(byKey.get('net_invested')?.points.map((p) => p.amount)).toEqual([1000, 0, 2000]);
    expect(byKey.get('liquid_cash')?.points.map((p) => p.amount)).toEqual([2900, 0, 4800]);
  });

  function trendsOf2022To2025WithPartial2025(selectedYear: number) {
    const { reports, income, expense, buy } = newCashFlowServices();
    income(10000, { date: '2023-06-01' });
    expense(4000, { date: '2023-07-01' });
    income(12500, { date: '2024-06-01' });
    expense(5000, { date: '2024-07-01' });
    buy(2000, { date: '2024-08-01' });
    income(3000, { date: '2025-02-01' });
    const afterCurrentPeriodTo = '2025-04-01';
    income(9999, { date: afterCurrentPeriodTo });
    buy(1000, { date: '2025-02-15' });

    const trends = unwrap(
      reports.trends({
        currency: 'EUR',
        from: 2022,
        to: 2025,
        current_period: { from: '2025-01-01', to: '2025-03-15' },
        selected_year: selectedYear,
      }),
    );
    return new Map(trends.rows.map((row) => [row.key, row]));
  }

  const growthPercent = (from: number, to: number) => ((to - from) / from) * 100;

  it('compares a selected year in the middle of the range with the year before', () => {
    const byKey = trendsOf2022To2025WithPartial2025(2024);
    expect(byKey.get('gross_income')?.growth_percent).toBeCloseTo(growthPercent(10000, 12500));
    expect(byKey.get('expenses')?.growth_percent).toBeCloseTo(growthPercent(4000, 5000));
    expect(byKey.get('net_savings')?.growth_percent).toBeCloseTo(growthPercent(10000 - 4000, 12500 - 5000));
    expect(byKey.get('liquid_cash')?.growth_percent).toBeCloseTo(growthPercent(6000, 5500));
    expect(byKey.get('net_invested')?.growth_percent, 'from 0 to another value').toBe(100);
    expect(byKey.get('taxes')?.growth_percent, '0 in both years').toBeNull();
  });

  it('compares the year in progress with the whole year before', () => {
    const byKey = trendsOf2022To2025WithPartial2025(2025);
    expect(byKey.get('gross_income')?.growth_percent).toBeCloseTo(growthPercent(12500, 3000));
    expect(byKey.get('gross_income')?.points[3]).toEqual({ year: 2025, amount: 3000, partial: true });
  });

  it('has no percent for the first year of the range', () => {
    const byKey = trendsOf2022To2025WithPartial2025(2022);
    expect([...byKey.values()].map((row) => row.growth_percent)).toEqual(Array(7).fill(null));
  });

  it('has no percent after a year below 0, and none for liquid cash after a year at 0', () => {
    const { reports, income, expense } = newCashFlowServices();
    expense(100, { date: '2023-07-01' });
    income(500, { date: '2024-06-01' });
    const rows = (selectedYear: number) =>
      new Map(
        unwrap(reports.trends({ currency: 'EUR', from: 2022, to: 2024, selected_year: selectedYear })).rows.map(
          (row) => [row.key, row.growth_percent],
        ),
      );
    expect(rows(2024).get('net_savings')).toBeNull();
    expect(rows(2024).get('liquid_cash')).toBeNull();
    expect(rows(2023).get('liquid_cash')).toBeNull();
    expect(rows(2023).get('expenses')).toBe(100);
  });
});
