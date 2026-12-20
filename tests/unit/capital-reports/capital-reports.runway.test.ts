import { describe, it, expect } from 'vitest';
import { capitalSetup, unwrap, YEAR } from './helpers';

function expenseOnThe15thOfEveryMonth(
  expense: ReturnType<typeof capitalSetup>['expense'],
  fromMonth: string,
  toMonth: string,
  amount: number,
  input: Record<string, unknown> = {},
) {
  for (let month = fromMonth; month <= toMonth;) {
    expense(amount, { date: `${month}-15`, ...input });
    const [year, index] = month.split('-').map(Number);
    month = index === 12 ? `${year + 1}-01` : `${year}-${String(index + 1).padStart(2, '0')}`;
  }
}

describe('CapitalReportService runway', () => {
  it('is the net worth, and the liquid cash, divided by the average spending of the last 12 whole months, in years and months; none without expenses', () => {
    const { reports, black, balance, buy, close, expense } = capitalSetup();
    buy(10, 100);
    close('VT', '2025-12-31', 120);
    balance(black.id, '2025-12-31', 25000);
    expect(unwrap(reports.summary(YEAR))).toMatchObject({
      monthly_expenses: 0,
      runway: { net_worth: null, liquid_cash: null },
      runway_change_months: { net_worth: null, liquid_cash: null },
    });
    expense(9999, { date: '2024-12-31' });
    expenseOnThe15thOfEveryMonth(expense, '2025-01', '2025-12', 1000);
    expense(9999, { date: '2026-01-01' });
    expect(unwrap(reports.summary(YEAR))).toMatchObject({
      monthly_expenses: 1000,
      runway: {
        net_worth: { total_months: 26, years: 2, months: 2 },
        liquid_cash: { total_months: 25, years: 2, months: 1 },
      },
    });
  });

  it('the change of the runway against the start is in months', () => {
    const { reports, black, balance, expense } = capitalSetup();
    expenseOnThe15thOfEveryMonth(expense, '2024-07', '2025-12', 1000);
    balance(black.id, '2025-06-30', 10000);
    balance(black.id, '2025-12-31', 13000);
    const summary = unwrap(reports.summary({ ...YEAR, from: '2025-07-01' }));
    expect(summary.runway.net_worth?.total_months).toBe(13);
    expect(summary.runway_change_months).toEqual({ net_worth: 3, liquid_cash: 3 });
  });

  it('the scenarios are the mandatory expenses only, all expenses, and all expenses plus 30%, each with its runway without the passive income', () => {
    const { reports, black, balance, expense } = capitalSetup();
    expenseOnThe15thOfEveryMonth(expense, '2025-01', '2025-12', 500, { mandatory: true });
    expenseOnThe15thOfEveryMonth(expense, '2025-01', '2025-12', 500);
    balance(black.id, '2025-12-31', 26000);
    const report = unwrap(reports.runwayScenarios(YEAR));
    expect(report).toMatchObject({
      as_of: '2025-12-31',
      months: { from: '2025-01-01', to: '2025-12-31', months: 12 },
      net_passive_monthly: 0,
      net_worth: 26000,
      liquid_cash: 26000,
    });
    expect(report.scenarios.map((scenario) => [scenario.key, scenario.monthly_spend])).toEqual([
      ['minimum', 500],
      ['baseline', 1000],
      ['stress', 1300],
    ]);
    expect(report.scenarios.map((scenario) => scenario.without_passive.net_worth?.total_months)).toEqual([52, 26, 20]);
    expect(report.scenarios[0].without_passive.liquid_cash).toEqual({ total_months: 52, years: 4, months: 4 });
    expect(report.scenarios[1]).toMatchObject({ passive_coverage_percent: 0, covered: false });
  });

  it('the net passive income per month is the passive income of the last 12 whole months less its expected tax, divided by 12; with it a runway is longer by the months gained', () => {
    const { reports, black, balance, expense, income, taxRates } = capitalSetup();
    taxRates({ 2025: 25 });
    expenseOnThe15thOfEveryMonth(expense, '2025-01', '2025-12', 500, { mandatory: true });
    expenseOnThe15thOfEveryMonth(expense, '2025-01', '2025-12', 500);
    income(3600, { passive: true });
    income(9999, { date: '2026-01-10', passive: true });
    balance(black.id, '2025-12-31', 26000);
    const report = unwrap(reports.runwayScenarios(YEAR));
    expect(report).toMatchObject({ net_passive_monthly: 225, net_worth: 25100, liquid_cash: 25100 });
    const [minimum, baseline, stress] = report.scenarios;
    expect(baseline).toMatchObject({
      key: 'baseline',
      monthly_spend: 1000,
      passive_coverage_percent: 22.5,
      covered: false,
      without_passive: { net_worth: { total_months: 25 }, liquid_cash: { total_months: 25 } },
      with_passive: { net_worth: { total_months: 32 }, liquid_cash: { total_months: 32 } },
      gain_months: { net_worth: 7, liquid_cash: 7 },
    });
    expect(minimum.gain_months.net_worth).toBe(41);
    expect(stress.gain_months.net_worth).toBe(4);
  });

  it('a scenario whose spending the passive income covers is covered and has no runway with it', () => {
    const { reports, black, balance, expense, income } = capitalSetup();
    expenseOnThe15thOfEveryMonth(expense, '2025-01', '2025-12', 500, { mandatory: true });
    expenseOnThe15thOfEveryMonth(expense, '2025-01', '2025-12', 500);
    income(7200, { passive: true });
    balance(black.id, '2025-12-31', 26000);
    const [minimum, baseline] = unwrap(reports.runwayScenarios(YEAR)).scenarios;
    expect(minimum).toMatchObject({
      passive_coverage_percent: 120,
      covered: true,
      with_passive: { net_worth: null, liquid_cash: null },
      gain_months: { net_worth: null, liquid_cash: null },
    });
    expect(baseline).toMatchObject({
      covered: false,
      with_passive: { net_worth: { total_months: 65 } },
      gain_months: { net_worth: 39 },
    });
  });
});
