import { describe, it, expect } from 'vitest';
import { newIncomeReportServices, unwrap, YEAR } from './helpers';

describe('IncomeReportService active and passive income', () => {
  it('an income with passive set and every dividend are passive, every other income is active, and one category can have both', () => {
    const { reports, category, income, dividend } = newIncomeReportServices();
    const interest = category('Interest');
    income(interest.id, 300, { passive: true });
    income(interest.id, 200);
    income(category('Salary').id, 1000);
    dividend(100);
    const summary = unwrap(reports.summary(YEAR));
    expect(summary.rows.map((row) => [row.category, row.total, row.active, row.passive])).toEqual([
      ['Salary', 1000, 1000, 0],
      ['Interest', 500, 200, 300],
      ['Dividends', 100, 0, 100],
    ]);
    expect(summary.totals).toMatchObject({ total: 1600, active: 1200, passive: 400 });
  });

  it('the structure has the passive percent, the dividends, the passive incomes without them, the passive count, and the passive average per whole month', () => {
    const { reports, category, income, dividend } = newIncomeReportServices();
    const interest = category('Interest');
    income(interest.id, 300, { passive: true });
    income(category('Salary').id, 1400);
    dividend(100);
    dividend(200, { date: '2025-02-10' });
    expect(unwrap(reports.summary(YEAR)).structure).toEqual({
      active: 1400,
      passive: 600,
      passive_percent: 30,
      dividends: 300,
      passive_incomes: 300,
      passive_count: 3,
      passive_monthly_average: 50,
      passive_annualized: null,
    });
  });

  it('the passive income of a partial year is annualized', () => {
    const { reports, dividend } = newIncomeReportServices();
    dividend(300, { date: '2025-02-10' });
    dividend(500, { date: '2025-04-02' });
    const structure = unwrap(reports.summary({ ...YEAR, to: '2025-04-05' })).structure;
    expect(structure).toMatchObject({ passive: 800, passive_monthly_average: 100, passive_annualized: 1200 });
  });
});
