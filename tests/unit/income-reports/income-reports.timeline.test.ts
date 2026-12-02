import { describe, it, expect } from 'vitest';
import { newIncomeReportServices, unwrap, YEAR } from './helpers';

describe('IncomeReportService.monthlyTimeline', () => {
  it('always has 12 months, each with its total, active, passive, expected tax, net income, and count', () => {
    const { reports, category, income, dividend } = newIncomeReportServices();
    const salary = category('Salary', { 2025: 10 });
    income(salary.id, 1000, { date: '2025-01-10' });
    income(salary.id, 500, { date: '2025-01-20', passive: true });
    dividend(200, { date: '2025-03-05' });
    const timeline = unwrap(reports.monthlyTimeline(YEAR));
    expect(timeline.points).toHaveLength(12);
    expect(timeline.points[0]).toEqual({
      month: 1,
      total: 1500,
      active: 1000,
      passive: 500,
      expected_tax: 150,
      net_income: 1350,
      count: 2,
      partial: false,
      future: false,
    });
    expect(timeline.points[1]).toMatchObject({ month: 2, total: 0, count: 0 });
    expect(timeline.points[2]).toMatchObject({ month: 3, total: 200, passive: 200, count: 1 });
  });

  it('a month the period cuts is partial and a month after it is still to come; the average is of the whole months, with the month of the highest total', () => {
    const { reports, category, income, dividend } = newIncomeReportServices();
    const salary = category('Salary');
    income(salary.id, 300, { date: '2025-01-10' });
    dividend(900, { date: '2025-02-10' });
    income(salary.id, 5000, { date: '2025-04-02' });
    const timeline = unwrap(reports.monthlyTimeline({ ...YEAR, to: '2025-04-05' }));
    expect(timeline.points.map((point) => [point.month, point.partial, point.future]).slice(2, 6)).toEqual([
      [3, false, false],
      [4, true, false],
      [5, false, true],
      [6, false, true],
    ]);
    expect(timeline).toMatchObject({
      whole_months: { from: '2025-01-01', to: '2025-03-31', months: 3 },
      average: 400,
      peak_month: 4,
    });
  });

  it('the month of the highest total is null without a month above zero', () => {
    const { reports } = newIncomeReportServices();
    expect(unwrap(reports.monthlyTimeline(YEAR))).toMatchObject({ average: 0, peak_month: null });
  });

  it('has the 12 monthly totals of every row, largest first', () => {
    const { reports, category, income, dividend } = newIncomeReportServices();
    const salary = category('Salary');
    income(salary.id, 300, { date: '2025-01-10' });
    income(salary.id, 200, { date: '2025-12-10' });
    dividend(900, { date: '2025-02-10' });
    const months = (values: Record<number, number>) => Array.from({ length: 12 }, (_, index) => values[index + 1] ?? 0);
    expect(unwrap(reports.monthlyTimeline(YEAR)).by_row).toEqual([
      { source: 'dividends', category_id: null, months: months({ 2: 900 }) },
      { source: 'incomes', category_id: salary.id, months: months({ 1: 300, 12: 200 }) },
    ]);
  });
});
