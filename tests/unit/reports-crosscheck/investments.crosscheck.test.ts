import { describe, it, expect } from 'vitest';
import { investmentSetup, unwrap, YEAR } from '../investment-reports/helpers';

/**
 * One set of investing: trades at two brokers in two currencies, a sale, a trade without a rate, daily-ish closes,
 * dividends with External charges and withheld taxes, a return, trading and service commissions with a refund, and
 * a tax linked to a trade.
 */
function investmentsData() {
  const setup = investmentSetup();
  const { freedom, ibkrAccount, black, buy, sell, dividend, tax, commission, close, stock, rate } = setup;
  rate('2025-01-01', 'USD', 'EUR', 0.9);
  rate('2025-07-01', 'USD', 'EUR', 0.8);
  const first = buy(10, 100, { date: '2024-11-10' });
  commission(2, { date: '2024-11-10', investment_id: first.id });
  const second = buy(20, 50, { date: '2025-02-10', stock: 'AAA', original_currency: 'USD', broker_id: freedom.id });
  commission(3, { date: '2025-02-10', investment_id: second.id, original_currency: 'USD' });
  tax(1, { date: '2025-02-10', investment_id: second.id, original_currency: 'USD' });
  const third = sell(4, 130, { date: '2025-05-20' });
  const charged = commission(2.5, {
    date: '2025-05-20',
    type: 'broker',
    investment_id: third.id,
    account_id: ibkrAccount.id,
  });
  commission(-0.5, { date: '2025-06-01', refund_of_id: charged.id });
  buy(5, 100, { date: '2025-08-10', stock: 'BND', original_currency: 'GBP' });
  buy(3, 110, { date: '2025-09-15' });
  commission(6, { date: '2025-03-31', type: 'broker', institution_id: freedom.id });
  commission(1.5, { date: '2025-10-31', type: 'banking', account_id: black.id });
  const paid = dividend(85, { date: '2025-03-15', account_id: ibkrAccount.id });
  tax(15, { date: '2025-03-15', external: true, dividend_id: paid.id });
  const usd = dividend(40, { date: '2025-08-20', stock: 'AAA', original_currency: 'USD', broker_id: freedom.id });
  tax(6, { date: '2025-08-20', dividend_id: usd.id, original_currency: 'USD' });
  tax(-2, { date: '2025-09-01', dividend_id: usd.id, original_currency: 'USD' });
  commission(0.7, { date: '2025-08-20', dividend_id: usd.id, original_currency: 'USD', external: true });
  dividend(30, { date: '2024-12-15' });
  stock('VT', { currency: 'EUR', asset_class: 'equities' });
  stock('AAA', { currency: 'USD', asset_class: 'equities' });
  for (const [date, vt, aaa] of [
    ['2024-12-31', 105, 48],
    ['2025-05-31', 120, 52],
    ['2025-06-14', 118, 55],
    ['2025-12-31', 140, 60],
  ] as const) {
    close('VT', date, vt);
    close('AAA', date, aaa);
  }
  return setup;
}

const PERIODS = [YEAR, { ...YEAR, to: '2025-06-15' }, { ...YEAR, from: '2025-05-01' }];

describe('Investments in several reports', () => {
  it('totals gives the buys, the sells, the net invested, the commissions, and the taxes of a period, equal to the summary of that period', () => {
    const { reports } = investmentsData();
    for (const period of PERIODS) {
      const summary = unwrap(reports.summary(period));
      const totals = reports.totals({ from: period.from, to: period.to }, period.currency);
      expect(totals).toMatchObject({
        buys: summary.buys,
        sells: summary.sells,
        net_invested: summary.net_invested,
        commissions: summary.commissions.total,
        taxes: summary.taxes,
      });
    }
    const year = reports.totals({ from: YEAR.from, to: YEAR.to }, 'EUR');
    expect(year).toMatchObject({
      buys: 20 * 50 * 0.9 + 3 * 110,
      sells: 520,
      net_invested: 20 * 50 * 0.9 + 3 * 110 - 520,
      unconverted: { count: 1, currencies: ['GBP'] },
    });
    expect(year.commissions).toBeCloseTo(3 * 0.9 + 2.5 - 0.5 + 6 + 1.5 + 0.7 * 0.8);
    expect(year.taxes).toBeCloseTo(0.9 + 15 + 6 * 0.8 - 2 * 0.8);
  });

  it('the gross dividends of the summary are equal to the dividends of the income report of the same period', () => {
    const { services, reports } = investmentsData();
    for (const period of PERIODS) {
      const income = services.incomeReports.totals({ from: period.from, to: period.to }, period.currency);
      expect(unwrap(reports.summary(period)).dividends.gross).toBeCloseTo(income.dividends);
      expect(unwrap(reports.dividends(period)).gross).toBeCloseTo(income.dividends);
    }
    expect(unwrap(reports.summary(YEAR)).dividends.gross).toBeCloseTo(85 + 15 + 40 * 0.8 + 0.7 * 0.8);
  });

  it('the portfolio of the summary is equal to the period summary of the portfolio valuation, and to the totals of the holdings by stock and by asset class', () => {
    const { services, reports } = investmentsData();
    for (const period of PERIODS) {
      const summary = unwrap(reports.summary(period));
      const portfolio = services.portfolio.periodSummary({ from: period.from, to: period.to }, period.currency);
      const totals = (point: { cost_basis: number; market_value: number; unrealized: unknown }) => ({
        cost_basis: point.cost_basis,
        market_value: point.market_value,
        unrealized: point.unrealized,
      });
      expect(totals(summary.start)).toEqual(totals(portfolio.start));
      expect(totals(summary.end)).toEqual(totals(portfolio.end));
      expect(summary).toMatchObject({
        buys: portfolio.buys,
        sells: portfolio.sells,
        realized: portfolio.realized,
        trade_count: portfolio.trade_count,
        oversold: portfolio.oversold,
        missing_prices: portfolio.missing_prices,
      });
      for (const group_by of ['stock', 'asset_class'] as const) {
        const holdings = unwrap(reports.holdings({ ...period, group_by }));
        expect(totals(holdings.totals)).toEqual(totals(summary.end));
        expect(holdings.rows.reduce((sum, row) => sum + row.market_value, 0)).toBeCloseTo(summary.end.market_value);
        expect(holdings.rows.reduce((sum, row) => sum + row.cost_basis, 0)).toBeCloseTo(summary.end.cost_basis);
      }
    }
  });

  it('the last month of the timeline and the year of the history are equal to the summary of that year, and the commissions and the dividends reports to their parts of the summary', () => {
    const { reports } = investmentsData();
    const summary = unwrap(reports.summary(YEAR));
    const december = unwrap(reports.monthlyTimeline(YEAR)).points[11];
    expect(december).toMatchObject({ cost_basis: summary.end.cost_basis, market_value: summary.end.market_value });
    const [year] = unwrap(reports.history({ currency: 'EUR', from: 2025, to: 2025 }));
    expect(year).toMatchObject({
      cost_basis: summary.end.cost_basis,
      market_value: summary.end.market_value,
      unrealized: summary.end.unrealized,
      return_percent: summary.end.return_percent,
      value_change_percent: summary.value_change_percent,
      buys: summary.buys,
      sells: summary.sells,
    });
    expect(year.dividends).toBeCloseTo(summary.dividends.gross);
    expect(year.taxes).toBeCloseTo(summary.taxes);
    expect(year.commissions).toBeCloseTo(summary.commissions.total);
    const months = unwrap(reports.monthlyTimeline(YEAR)).points;
    expect(months.reduce((sum, month) => sum + month.buys, 0)).toBeCloseTo(summary.buys);
    expect(months.reduce((sum, month) => sum + month.net_dividends, 0)).toBeCloseTo(summary.dividends.net);
    for (const period of PERIODS) {
      const one = unwrap(reports.summary(period));
      const commissions = unwrap(reports.commissions(period));
      expect(commissions).toMatchObject({
        total: one.commissions.total,
        trading: one.commissions.trading,
        service: one.commissions.service,
        average_per_trade: one.commissions.average_per_trade,
        trade_count: one.trade_count,
      });
      expect(commissions.rows.reduce((sum, row) => sum + row.total, 0)).toBeCloseTo(one.commissions.total);
      const dividends = unwrap(reports.dividends(period));
      const { gross, taxes, commissions: charged, net, count } = one.dividends;
      expect(dividends).toMatchObject({ gross, taxes, commissions: charged, net, count });
      expect(dividends.rows.reduce((sum, row) => sum + row.net, 0)).toBeCloseTo(net);
    }
  });

  it('the year of the current period in the history is equal to the summary of that period', () => {
    const { reports } = investmentsData();
    const current_period = { from: '2025-01-01', to: '2025-06-15' };
    const summary = unwrap(reports.summary({ ...current_period, currency: 'EUR' }));
    const [year] = unwrap(reports.history({ currency: 'EUR', from: 2025, to: 2025, current_period }));
    expect(year).toMatchObject({
      partial: true,
      cost_basis: summary.end.cost_basis,
      market_value: summary.end.market_value,
      buys: summary.buys,
      sells: summary.sells,
    });
    expect(year.dividends).toBeCloseTo(summary.dividends.gross);
    expect(year.taxes).toBeCloseTo(summary.taxes);
    expect(year.commissions).toBeCloseTo(summary.commissions.total);
  });

  it('the points of the trends are equal to the years of the history', () => {
    const { reports } = investmentsData();
    const options = { currency: 'EUR', from: 2024, to: 2025, current_period: { from: '2025-01-01', to: '2025-06-15' } };
    const history = unwrap(reports.history(options));
    const trends = unwrap(reports.trends(options));
    for (const row of trends.rows) {
      expect(row.points).toEqual(
        history.map((point) => ({ year: point.year, amount: point[row.key], partial: point.partial })),
      );
    }
  });
});
