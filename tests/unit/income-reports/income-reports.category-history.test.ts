import { describe, it, expect } from 'vitest';
import { newIncomeReportServices, unwrap } from './helpers';

const RANGE = { currency: 'EUR', from: 2023, to: 2025, selected_year: 2025 };

describe('IncomeReportService.categoryHistory', () => {
  it('has the gross of every row per year with its growth, and the same for all passive income together', () => {
    const { reports, category, income, dividend } = newIncomeReportServices();
    const salary = category('Salary');
    const interest = category('Interest');
    income(salary.id, 1000, { date: '2023-03-10' });
    income(salary.id, 1500, { date: '2025-03-10' });
    income(interest.id, 100, { date: '2024-03-10', passive: true });
    income(interest.id, 50, { date: '2025-03-10' });
    dividend(200, { date: '2024-05-10' });
    dividend(300, { date: '2025-05-10' });
    category('Gifts');
    const history = unwrap(reports.categoryHistory(RANGE));
    expect(history.rows).toEqual([
      { source: 'dividends', category_id: null, category: 'Dividends', color: null, total: 500, growth_percent: 50 },
      {
        source: 'incomes',
        category_id: interest.id,
        category: 'Interest',
        color: interest.color,
        total: 150,
        growth_percent: -50,
      },
      {
        source: 'incomes',
        category_id: salary.id,
        category: 'Salary',
        color: salary.color,
        total: 2500,
        growth_percent: 100,
      },
    ]);
    expect(history.points).toEqual([
      { year: 2023, totals: [0, 0, 1000] },
      { year: 2024, totals: [200, 100, 0] },
      { year: 2025, totals: [300, 50, 1500] },
    ]);
    expect(history.passive).toEqual({
      total: 600,
      growth_percent: 0,
      points: [
        { year: 2023, amount: 0 },
        { year: 2024, amount: 300 },
        { year: 2025, amount: 300 },
      ],
    });
  });

  it('a row whose records all lack a rate is left out', () => {
    const { reports, category, income, dividend } = newIncomeReportServices();
    const salary = category('Salary');
    const rent = category('Rent');
    income(salary.id, 1000, { date: '2024-03-10' });
    income(rent.id, 800, { date: '2024-04-01', original_currency: 'PLN' });
    dividend(50, { date: '2025-05-10', original_currency: 'PLN' });
    const history = unwrap(reports.categoryHistory(RANGE));
    expect(history.rows.map((row) => row.category)).toEqual(['Salary']);
    expect(history.points.map((point) => point.totals)).toEqual([[0], [1000], [0]]);
  });

  it('compares the selected year with the year before, the year in progress too', () => {
    const { reports, category, income } = newIncomeReportServices();
    const salary = category('Salary');
    income(salary.id, 1000, { date: '2023-03-10' });
    income(salary.id, 1200, { date: '2024-03-10', passive: true });
    income(salary.id, 300, { date: '2025-01-10', passive: true });
    const growthOf = (selected_year: number) => {
      const history = unwrap(
        reports.categoryHistory({
          ...RANGE,
          selected_year,
          current_period: { from: '2025-01-01', to: '2025-02-15' },
        }),
      );
      return { row: history.rows[0].growth_percent, passive: history.passive.growth_percent };
    };
    expect(growthOf(2024)).toEqual({ row: 20, passive: 100 });
    expect(growthOf(2025)).toEqual({ row: -75, passive: -75 });
    expect(growthOf(2023)).toEqual({ row: null, passive: null });
  });
});

describe('IncomeReportService.categoryHistory Unknown category', () => {
  it('the Unknown category is a row only where its amount is not 0 in some year', () => {
    const { reports, category, income } = newIncomeReportServices();
    const salary = category('Salary');
    income(salary.id, 1000, { date: '2024-03-10' });
    const lost = income(0, 300, { date: '2024-03-10' });
    income(0, -300, { date: '2024-03-20', refund_of_id: lost.id });
    expect(unwrap(reports.categoryHistory(RANGE)).rows.map((row) => row.category)).toEqual(['Salary']);
    income(0, 100, { date: '2025-03-10' });
    expect(unwrap(reports.categoryHistory(RANGE)).rows.map((row) => row.category)).toEqual(['Salary', 'Unknown']);
  });
});
