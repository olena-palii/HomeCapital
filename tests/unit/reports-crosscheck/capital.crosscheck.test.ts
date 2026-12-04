import { describe, it, expect } from 'vitest';
import { capitalSetup, unwrap, YEAR } from '../capital-reports/helpers';

/**
 * One set of capital: trades of two stocks in two currencies with a sale, closes, balances of a bank, a broker, and
 * Cash in two currencies, all of 2025 dated December 31, taxed incomes of 2024 and 2025 with a tax paid, and
 * expenses.
 */
function capitalData() {
  const setup = capitalSetup();
  const { black, main, wallet, balance, buy, sell, close, stock, rate, taxRates, income, tax, expense } = setup;
  rate('2025-01-01', 'USD', 'EUR', 0.9);
  rate('2025-12-31', 'USD', 'EUR', 0.8);
  buy(10, 100, { date: '2024-11-10' });
  buy(5, 40, { date: '2025-02-10', stock: 'AAA', original_currency: 'USD' });
  stock('AAA', { currency: 'USD' });
  sell(4, 130, { date: '2025-05-20' });
  buy(3, 110, { date: '2025-09-15' });
  for (const [date, vt, aaa] of [
    ['2024-12-31', 105, 38],
    ['2025-05-31', 120, 45],
    ['2025-06-14', 118, 47],
    ['2025-12-31', 140, 50],
  ] as const) {
    close('VT', date, vt);
    close('AAA', date, aaa);
  }
  balance(black.id, '2024-12-31', 3000);
  balance(black.id, '2025-12-31', 4000);
  balance(black.id, '2025-12-31', 500, { original_currency: 'USD' });
  balance(main.id, '2025-12-31', 700);
  balance(wallet.id, '2025-12-31', 150);
  taxRates({ 2024: 10, 2025: 20 });
  income(5000, { date: '2024-04-10' });
  income(12000, { date: '2025-03-10' });
  income(2400, { date: '2025-08-10', passive: true });
  tax(1000, { date: '2025-09-01' });
  for (let month = 1; month <= 12; month += 1)
    expense(800, { date: `2025-${String(month).padStart(2, '0')}-15`, mandatory: month % 2 === 0 });
  return setup;
}

const PERIODS = [YEAR, { ...YEAR, to: '2025-06-15' }, { ...YEAR, from: '2025-05-01' }];

describe('Capital in several reports', () => {
  it('totals gives the capital on a day, equal to the end of the summary of a period that ends on it', () => {
    const { reports } = capitalData();
    for (const period of PERIODS)
      expect(reports.totals(period.to, period.currency)).toEqual(unwrap(reports.summary(period)).end);
  });

  it('the investments are equal to the market value of the investment report, the taxes due to those of the taxes due of the two years, and the net invested of the attribution to that of the investment report', () => {
    const { services, reports } = capitalData();
    for (const period of PERIODS) {
      const summary = unwrap(reports.summary(period));
      const investments = unwrap(services.investmentReports.summary(period));
      expect(summary.end.investments).toBeCloseTo(investments.end.market_value, 9);
      expect(summary.start.investments).toBeCloseTo(investments.start.market_value, 9);
      expect(summary.attribution.net_invested).toBeCloseTo(investments.net_invested, 9);
      const year = Number(period.to.slice(0, 4));
      const due = services.taxesDue.forTaxYear(year, 'EUR').due + services.taxesDue.forTaxYear(year - 1, 'EUR').due;
      expect(summary.end.taxes_due).toBeCloseTo(due, 9);
    }
    expect(unwrap(reports.summary(YEAR)).end.taxes_due).toBeCloseTo(1880, 9);
  });

  it('for a year whose balances are all dated December 31 the liquid cash before taxes is equal to the total balance of that year of BalanceService', () => {
    const { services, reports } = capitalData();
    const balances = services.balances.list({ currency: 'EUR', date_from: '2025-01-01', date_to: '2025-12-31' });
    expect(reports.totals('2025-12-31', 'EUR').liquid_before_taxes).toBeCloseTo(balances.summary?.totalAmount ?? 0, 9);
    expect(balances.summary?.totalAmount ?? 0).toBeCloseTo(5250, 9);
  });

  it('the last month of the timeline, the year of the history, and the totals of the accounts are equal to the summary', () => {
    const { reports } = capitalData();
    const summary = unwrap(reports.summary(YEAR));
    const december = unwrap(reports.monthlyTimeline(YEAR)).points[11];
    expect(december).toMatchObject({
      investments: summary.end.investments,
      banks: summary.end.banks,
      cash: summary.end.cash,
      total: summary.end.investments + summary.end.liquid_before_taxes,
    });
    expect(unwrap(reports.monthlyTimeline(YEAR)).taxes_due).toBe(summary.end.taxes_due);
    const [point] = unwrap(reports.history({ currency: 'EUR', from: 2025, to: 2025 }));
    expect(point).toMatchObject({ ...summary.end, monthly_expenses: summary.monthly_expenses, runway: summary.runway });
    const accounts = unwrap(reports.accounts(YEAR));
    expect(accounts).toMatchObject({
      banks: summary.end.banks,
      cash: summary.end.cash,
      total: summary.end.liquid_before_taxes,
      taxes_due: summary.end.taxes_due,
      net_total: summary.end.liquid_cash,
    });
    expect(accounts.rows).toHaveLength(summary.accounts);
    const scenarios = unwrap(reports.runwayScenarios(YEAR));
    expect(scenarios).toMatchObject({ net_worth: summary.end.net_worth, liquid_cash: summary.end.liquid_cash });
    const history = unwrap(reports.history({ currency: 'EUR', from: 2024, to: 2025 }));
    const trends = unwrap(reports.trends({ currency: 'EUR', from: 2024, to: 2025 }));
    for (const row of trends.rows) {
      expect(row.points.map((p) => p.amount)).toEqual(history.map((h) => h[row.key]));
    }
  });

  it('the monthly spending and the runway of the summary are equal to those of the baseline scenario of the same period', () => {
    const { reports } = capitalData();
    for (const period of PERIODS) {
      const summary = unwrap(reports.summary(period));
      const baseline = unwrap(reports.runwayScenarios(period)).scenarios.find(
        (scenario) => scenario.key === 'baseline',
      );
      expect(summary.monthly_expenses).toBeGreaterThan(0);
      expect(baseline?.monthly_spend).toBeCloseTo(summary.monthly_expenses, 9);
      expect(baseline?.without_passive).toEqual(summary.runway);
    }
  });
});
