import { describe, it, expect } from 'vitest';
import { newIncomeReportServices, unwrap, YEAR } from './helpers';

describe('IncomeReportService.monthlySummary', () => {
  it('divides every amount and count of the whole months of the period by their number, and leaves a partial month out', () => {
    const { reports, category, income, dividend, tax } = newIncomeReportServices();
    const salary = category('Salary', { 2025: 10 });
    income(salary.id, 1000, { date: '2025-01-10' });
    income(salary.id, 2000, { date: '2025-02-10', passive: true });
    tax(30, { withheld: true, dividend_id: dividend(300, { date: '2025-03-31' }).id });
    income(salary.id, 9000, { date: '2025-04-02' });
    const report = unwrap(reports.monthlySummary({ ...YEAR, to: '2025-04-05' }));
    expect(report.period).toEqual({ from: '2025-01-01', to: '2025-03-31', months: 3 });
    expect(
      report.rows.map((row) => [row.category, row.total, row.active, row.passive, row.expected_tax, row.count]),
    ).toEqual([
      ['Salary', 1000, 1000 / 3, 2000 / 3, 100, 2 / 3],
      ['Dividends', 100, 0, 100, 10, 1 / 3],
    ]);
    expect(report.totals).toEqual({
      total: 1100,
      active: 1000 / 3,
      passive: 2300 / 3,
      expected_tax: 110,
      net_income: 990,
      count: 1,
    });
  });
});
