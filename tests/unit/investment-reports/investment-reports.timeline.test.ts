import { describe, it, expect } from 'vitest';
import { investmentSetup, unwrap, YEAR } from './helpers';

describe('InvestmentReportService.monthlyTimeline', () => {
  it('always has 12 months, each with its buys and sells, the cost and the value of its last day, and its dividends with their taxes', () => {
    const { reports, buy, sell, dividend, tax, commission, close, stock } = investmentSetup();
    buy(10, 100, { date: '2025-02-10' });
    sell(5, 120, { date: '2025-04-10' });
    stock('VT', { currency: 'EUR' });
    close('VT', '2025-02-27', 110);
    close('VT', '2025-04-30', 130);
    const paid = dividend(50, { date: '2025-04-15' });
    tax(5, { date: '2025-04-15', dividend_id: paid.id });
    commission(1, { date: '2025-04-15', dividend_id: paid.id });
    const { points } = unwrap(reports.monthlyTimeline(YEAR));
    expect(points).toHaveLength(12);
    expect(points[0]).toEqual({
      month: 1,
      buys: 0,
      sells: 0,
      cost_basis: 0,
      market_value: 0,
      unrealized: 0,
      dividends: 0,
      dividend_taxes: 0,
      net_dividends: 0,
      partial: false,
      future: false,
    });
    expect(points[1]).toMatchObject({ month: 2, buys: 1000, cost_basis: 1000, market_value: 1100 });
    expect(points[2]).toMatchObject({ month: 3, buys: 0, cost_basis: 1000, market_value: 1100 });
    expect(points[3]).toMatchObject({
      month: 4,
      sells: 600,
      cost_basis: 500,
      market_value: 650,
      dividends: 50,
      dividend_taxes: 5,
      net_dividends: 44,
    });
  });

  it('a month the period cuts is partial with the cost and the value of the last day of the period, a month after it is still to come; the averages are of the whole months', () => {
    const { reports, buy, dividend, close, stock } = investmentSetup();
    buy(10, 100, { date: '2026-01-10' });
    buy(2, 100, { date: '2026-02-10' });
    buy(1, 100, { date: '2026-03-10' });
    dividend(30, { date: '2026-01-20' });
    dividend(90, { date: '2026-03-12' });
    stock('VT', { currency: 'EUR' });
    close('VT', '2026-03-13', 150);
    const report = unwrap(reports.monthlyTimeline({ currency: 'EUR', from: '2026-01-01', to: '2026-03-15' }));
    expect(report.points[2]).toMatchObject({
      month: 3,
      buys: 100,
      cost_basis: 1300,
      market_value: 1950,
      dividends: 90,
      partial: true,
      future: false,
    });
    expect(report.points[3]).toMatchObject({ month: 4, cost_basis: 0, market_value: 0, partial: false, future: true });
    expect(report).toMatchObject({ buys_average: 600, dividends_average: 15 });
  });
});
