import { describe, it, expect } from 'vitest';
import { investmentSetup, unwrap, YEAR } from './helpers';

describe('InvestmentReportService.dividends', () => {
  it('the dividends are the whole amounts of the dividends of the period: the converted amount plus the External charges linked to them', () => {
    const { reports, dividend, tax, commission, rate } = investmentSetup();
    rate('2025-06-10', 'USD', 'EUR', 0.9);
    const paid = dividend(85);
    tax(15, { external: true, dividend_id: paid.id });
    commission(1, { external: true, dividend_id: paid.id });
    dividend(100, { original_currency: 'USD' });
    dividend(50, { date: '2024-12-31' });
    expect(unwrap(reports.dividends(YEAR))).toMatchObject({ gross: 85 + 15 + 1 + 90, count: 2 });
  });

  it('the net dividends are the gross less the taxes and the commissions linked to dividends and dated in the period; a tax dated after the period is of the next one', () => {
    const { reports, buy, dividend, tax, commission, ibkrAccount } = investmentSetup();
    const trade = buy(10, 100);
    const paid = dividend(100, { account_id: ibkrAccount.id });
    const late = dividend(50, { date: '2025-12-20', account_id: ibkrAccount.id });
    tax(15, { dividend_id: paid.id, account_id: ibkrAccount.id });
    tax(5, { date: '2026-01-05', dividend_id: late.id, account_id: ibkrAccount.id });
    commission(2, { dividend_id: paid.id, account_id: ibkrAccount.id });
    commission(3, { investment_id: trade.id, account_id: ibkrAccount.id });
    tax(4, { investment_id: trade.id, account_id: ibkrAccount.id });
    expect(unwrap(reports.dividends(YEAR))).toMatchObject({ gross: 150, taxes: 15, commissions: 2, net: 133 });
    expect(unwrap(reports.dividends({ ...YEAR, from: '2026-01-01', to: '2026-03-15' }))).toMatchObject({
      gross: 0,
      taxes: 5,
      net: -5,
    });
  });

  it('has a row per stock, largest gross first, with share and count, and the share of the net of the gross', () => {
    const { services, reports, dividend, tax } = investmentSetup();
    const vt = dividend(100);
    dividend(50, { date: '2025-07-10' });
    dividend(200, { stock: 'AAA' });
    dividend(-20, { stock: 'BBB' });
    tax(30, { dividend_id: vt.id });
    const report = unwrap(reports.dividends(YEAR));
    const id = (ticker: string) => services.stocks.findByTicker(ticker)?.id;
    expect(report.rows).toEqual([
      {
        stock_id: id('AAA'),
        ticker: 'AAA',
        gross: 200,
        taxes: 0,
        commissions: 0,
        net: 200,
        count: 1,
        percent: (200 / 350) * 100,
      },
      {
        stock_id: id('VT'),
        ticker: 'VT',
        gross: 150,
        taxes: 30,
        commissions: 0,
        net: 120,
        count: 2,
        percent: (150 / 350) * 100,
      },
      { stock_id: id('BBB'), ticker: 'BBB', gross: -20, taxes: 0, commissions: 0, net: -20, count: 1, percent: null },
    ]);
    expect(report.net_percent).toBeCloseTo((300 / 330) * 100);
  });

  it('a partial year has the average of the net dividends per whole month, their run-rate, and the year-over-year by the run-rate', () => {
    const { reports, dividend, tax } = investmentSetup();
    dividend(600, { date: '2025-05-10' });
    dividend(100, { date: '2026-01-10' });
    const february = dividend(50, { date: '2026-02-10' });
    tax(10, { date: '2026-02-10', dividend_id: february.id });
    dividend(100, { date: '2026-03-10' });
    const period = { currency: 'EUR', from: '2026-01-01', to: '2026-03-15' };
    expect(unwrap(reports.dividends(period))).toMatchObject({ net: 240, net_monthly_average: 70, net_annualized: 840 });
    expect(unwrap(reports.summary(period)).dividends).toMatchObject({
      gross: 250,
      net: 240,
      monthly_average: 75,
      net_monthly_average: 70,
      net_annualized: 840,
      annualized_total: 900,
      previous_year_total: 600,
      yoy_percent: 50,
    });
    expect(unwrap(reports.dividends(YEAR))).toMatchObject({ net_monthly_average: 50, net_annualized: null });
  });

  it('unconverted names an External tax of a dividend once, and no fee that is not of a dividend', () => {
    const { reports, buy, dividend, tax, commission } = investmentSetup();
    const paid = dividend(100);
    tax(10, { original_currency: 'GBP', external: true, dividend_id: paid.id });
    const trade = buy(10, 100);
    commission(2, { original_currency: 'JPY', investment_id: trade.id });
    commission(3, { original_currency: 'JPY' });
    tax(1, { original_currency: 'JPY', investment_id: trade.id });
    expect(unwrap(reports.dividends(YEAR)).unconverted).toEqual({ count: 1, currencies: ['GBP'] });
  });
});
