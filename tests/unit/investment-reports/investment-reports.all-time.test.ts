import { describe, it, expect } from 'vitest';
import { investmentSetup, unwrap } from './helpers';

const AS_OF = { as_of: '2025-12-31', currency: 'EUR' };

describe('InvestmentReportService.allTime', () => {
  it('lists every position ever held by stock, open and closed, with invested, cost, unrealized, realized, dividends, taxes, and commissions up to the day', () => {
    const { services, reports, buy, sell, dividend, tax, commission, close, stock } = investmentSetup();
    const first = buy(10, 100, { date: '2023-05-10' });
    sell(10, 130, { date: '2024-05-10' });
    buy(5, 100, { date: '2024-06-10', stock: 'AAA' });
    const paid = dividend(40, { date: '2024-03-10' });
    tax(4, { date: '2024-03-10', dividend_id: paid.id });
    commission(2, { date: '2023-05-10', investment_id: first.id });
    dividend(99, { date: '2026-01-10' });
    stock('AAA', { currency: 'EUR' });
    close('AAA', '2025-12-31', 120);
    const report = unwrap(reports.allTime({ ...AS_OF, group_by: 'stock' }));
    const id = (ticker: string) => String(services.stocks.findByTicker(ticker)?.id);
    expect(report.rows).toEqual([
      {
        group: 'stock',
        key: id('VT'),
        name: 'VT',
        closed: true,
        invested: 1000,
        cost_basis: 0,
        unrealized: 0,
        realized: 300,
        dividends: 40,
        taxes: 4,
        commissions: 2,
        net_return: 334,
        return_percent: 33.4,
      },
      {
        group: 'stock',
        key: id('AAA'),
        name: 'AAA',
        closed: false,
        invested: 500,
        cost_basis: 500,
        unrealized: 100,
        realized: 0,
        dividends: 0,
        taxes: 0,
        commissions: 0,
        net_return: 100,
        return_percent: 20,
      },
    ]);
    expect(report).toMatchObject({ as_of: '2025-12-31', group_by: 'stock' });
    expect(report.totals).toMatchObject({
      invested: 1500,
      fees: 6,
      unrealized_percent: (100 / 1500) * 100,
      realized_percent: (300 / 1500) * 100,
      dividends_percent: (40 / 1500) * 100,
      taxes_percent: (4 / 1500) * 100,
      commissions_percent: (2 / 1500) * 100,
      fees_percent: (6 / 1500) * 100,
    });
  });

  it('the net return is unrealized plus realized plus dividends less taxes and commissions, its percent of invested; rows come largest net return first', () => {
    const { reports, buy, sell, dividend, tax, commission, close, stock } = investmentSetup();
    const vt = buy(10, 100, { date: '2024-05-10' });
    sell(5, 80, { date: '2024-06-10' });
    buy(10, 10, { stock: 'AAA' });
    buy(10, 10, { stock: 'BBB' });
    const paid = dividend(30, { date: '2024-07-10' });
    tax(3, { date: '2024-07-10', dividend_id: paid.id });
    commission(5, { date: '2024-05-10', investment_id: vt.id });
    stock('VT', { currency: 'EUR' });
    close('VT', '2025-12-31', 90);
    const rows = unwrap(reports.allTime({ ...AS_OF, group_by: 'stock' })).rows;
    expect(rows.map((row) => [row.name, row.net_return, row.return_percent])).toEqual([
      ['AAA', -100, -100],
      ['BBB', -100, -100],
      ['VT', -50 - 100 + 30 - 3 - 5, ((-50 - 100 + 30 - 3 - 5) / 1000) * 100],
    ]);
  });

  it('groups by asset class and by broker; a group is closed only when every position of it is sold out; the totals hold the service commissions no row has', () => {
    const { reports, ibkr, freedom, buy, sell, dividend, commission, stock } = investmentSetup();
    buy(10, 100, { date: '2024-05-10' });
    sell(10, 110, { date: '2024-06-10' });
    buy(4, 50, { date: '2024-05-10', stock: 'AAA' });
    buy(2, 100, { date: '2024-05-10', stock: 'BND', broker_id: freedom.id });
    dividend(20, { date: '2024-07-10', broker_id: freedom.id, stock: 'BND' });
    stock('VT', { asset_class: 'equities' });
    stock('AAA', { asset_class: 'equities' });
    commission(7, { date: '2024-05-10', type: 'broker', institution_id: ibkr.id });
    commission(1, { date: '2024-05-10', type: 'banking' });
    const byClass = unwrap(reports.allTime({ ...AS_OF, group_by: 'asset_class' }));
    expect(byClass.rows.map((row) => [row.group, row.key, row.closed, row.invested, row.commissions])).toEqual([
      ['asset_class', 'equities', false, 1200, 0],
      ['asset_class', 'unknown', false, 200, 0],
    ]);
    expect(byClass.totals).toMatchObject({ invested: 1400, realized: 100, dividends: 20, commissions: 8 });
    const byBroker = unwrap(reports.allTime({ ...AS_OF, group_by: 'broker' }));
    expect(byBroker.rows.map((row) => [row.name, row.closed, row.invested, row.dividends, row.commissions])).toEqual([
      ['Interactive Brokers', false, 1200, 0, 7],
      ['Freedom Finance', false, 200, 20, 0],
    ]);
    sell(4, 50, { date: '2025-01-10', stock: 'AAA' });
    expect(
      unwrap(reports.allTime({ ...AS_OF, group_by: 'asset_class' })).rows.find((row) => row.key === 'equities')?.closed,
    ).toBe(true);
  });

  it('answers null percentages in totals when nothing was invested', () => {
    const { reports } = investmentSetup();
    const report = unwrap(reports.allTime({ ...AS_OF, group_by: 'stock' }));
    expect(report.totals).toMatchObject({
      invested: 0,
      unrealized_percent: null,
      realized_percent: null,
      dividends_percent: null,
      taxes_percent: null,
      commissions_percent: null,
      fees_percent: null,
    });
  });
});
