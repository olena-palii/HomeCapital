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

    const trends = unwrap(reports.trends({ currency: 'EUR', from: 2022, to: 2024 }));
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

  it('computes growth from the first whole year above 0 to the latest whole year, and null without two such years; the current year is partial', () => {
    const { reports, income, expense, buy } = newCashFlowServices();
    // 2022: no records (all 0)
    // 2023: first whole year with income & expense, no investments
    income(10000, { date: '2023-06-01' });
    expense(4000, { date: '2023-07-01' });
    // 2024: second whole year with income, expense, and first investment
    income(12500, { date: '2024-06-01' });
    expense(5000, { date: '2024-07-01' });
    buy(2000, { date: '2024-08-01' });
    // 2025: partial year (excluded from growth)
    income(3000, { date: '2025-02-01' });
    income(9999, { date: '2025-04-01' }); // after current_period.to
    buy(1000, { date: '2025-02-15' });

    const trends = unwrap(
      reports.trends({
        currency: 'EUR',
        from: 2022,
        to: 2025,
        current_period: { from: '2025-01-01', to: '2025-03-15' },
      }),
    );
    const byKey = new Map(trends.rows.map((row) => [row.key, row]));

    // Gross income: 2023 (10000) -> 2024 (12500) = +25%
    expect(byKey.get('gross_income')?.growth_percent).toBeCloseTo(25);
    expect(byKey.get('gross_income')?.points[3]).toEqual({ year: 2025, amount: 3000, partial: true });

    // Expenses: 2023 (4000) -> 2024 (5000) = +25%
    expect(byKey.get('expenses')?.growth_percent).toBeCloseTo(25);

    // Net savings: 2023 (6000) -> 2024 (7500) = +25%
    expect(byKey.get('net_savings')?.growth_percent).toBeCloseTo(25);

    // Net invested: only 2024 is a whole year > 0 (2025 is partial) -> null
    expect(byKey.get('net_invested')?.growth_percent).toBeNull();
    expect(byKey.get('net_invested')?.points[3]).toEqual({ year: 2025, amount: 1000, partial: true });

    // Taxes & fees: never above 0 -> null
    expect(byKey.get('taxes')?.growth_percent).toBeNull();
    expect(byKey.get('fees')?.growth_percent).toBeNull();

    // Liquid cash: 2023 (6000) -> 2024 (5500) = -8.333...%
    expect(byKey.get('liquid_cash')?.growth_percent).toBeCloseTo(((5500 - 6000) / 6000) * 100);
  });
});
