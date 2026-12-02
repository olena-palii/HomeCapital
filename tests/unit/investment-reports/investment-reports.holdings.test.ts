import { describe, it, expect } from 'vitest';
import { investmentSetup, unwrap, YEAR } from './helpers';

describe('InvestmentReportService.holdings', () => {
  it('by stock lists the open positions of every broker as one pool, largest market value first, with quantity, cost, value, weight, unrealized gain, return percent, and the close used', () => {
    const { services, reports, freedom, buy, sell, close, stock } = investmentSetup();
    buy(10, 100);
    buy(10, 200, { broker_id: freedom.id });
    buy(4, 50, { stock: 'AAA' });
    buy(1, 10, { stock: 'OLD' });
    sell(1, 10, { stock: 'OLD', date: '2025-07-10' });
    stock('VT', { currency: 'EUR', asset_class: 'equities' });
    stock('AAA', { currency: 'EUR' });
    close('VT', '2025-12-30', 180);
    close('AAA', '2025-12-31', 100);
    const report = unwrap(reports.holdings({ ...YEAR, group_by: 'stock' }));
    const vt = services.stocks.findByTicker('VT');
    expect(report.rows.map((row) => row.name)).toEqual(['VT', 'AAA']);
    expect(report.rows[0]).toMatchObject({
      group: 'stock',
      key: String(vt?.id),
      name: 'VT',
      quantity: 20,
      cost_basis: 3000,
      market_value: 3600,
      unrealized: { gain: 600 },
      return_percent: 20,
      weight: (3600 / 4000) * 100,
      asset_class: 'equities',
      price_currency: 'EUR',
      close: 180,
      price_date: '2025-12-30',
    });
    expect(report.totals).toMatchObject({ cost_basis: 3200, market_value: 4000, unrealized: { gain: 800 } });
    expect(report).toMatchObject({ period: { from: YEAR.from, to: YEAR.to }, group_by: 'stock' });
  });

  it('a stock lists the brokers that hold it as its parts, each with its own quantity, cost, value, and share', () => {
    const { reports, ibkr, freedom, buy, sell, close, stock } = investmentSetup();
    buy(10, 100);
    buy(30, 200, { broker_id: freedom.id });
    buy(5, 100, { broker_id: freedom.id, stock: 'AAA' });
    sell(5, 100, { broker_id: freedom.id, stock: 'AAA', date: '2025-07-10' });
    buy(5, 100, { stock: 'AAA' });
    stock('VT', { currency: 'EUR' });
    close('VT', '2025-12-31', 200);
    const [vt, aaa] = unwrap(reports.holdings({ ...YEAR, group_by: 'stock' })).rows;
    expect(vt.parts).toEqual([
      {
        group: 'broker',
        key: String(freedom.id),
        name: 'Freedom Finance',
        quantity: 30,
        cost_basis: 6000,
        market_value: 6000,
        percent: 75,
        return_percent: 0,
      },
      {
        group: 'broker',
        key: String(ibkr.id),
        name: 'Interactive Brokers',
        quantity: 10,
        cost_basis: 1000,
        market_value: 2000,
        percent: 25,
        return_percent: 100,
      },
    ]);
    expect(aaa.parts.map((part) => part.name)).toEqual(['Interactive Brokers']);
  });

  it('by asset class sums the stocks of a class, a stock without one under unknown, with the stocks as parts', () => {
    const { reports, freedom, buy, close, stock } = investmentSetup();
    buy(10, 100);
    buy(10, 100, { broker_id: freedom.id });
    buy(5, 100, { stock: 'AAA' });
    buy(1, 300, { stock: 'BND' });
    stock('VT', { currency: 'EUR', asset_class: 'equities' });
    stock('AAA', { currency: 'EUR', asset_class: 'equities' });
    stock('BND', { currency: 'EUR' });
    close('VT', '2025-12-31', 110);
    close('AAA', '2025-12-31', 120);
    close('BND', '2025-12-31', 300);
    const report = unwrap(reports.holdings({ ...YEAR, group_by: 'asset_class' }));
    expect(report.rows.map((row) => [row.key, row.name, row.cost_basis, row.market_value, row.quantity])).toEqual([
      ['equities', 'equities', 2500, 2800, null],
      ['unknown', 'unknown', 300, 300, null],
    ]);
    expect(report.rows[0].weight).toBeCloseTo((2800 / 3100) * 100);
    expect(report.rows[0].parts.map((part) => [part.group, part.name, part.quantity, part.market_value])).toEqual([
      ['stock', 'VT', 20, 2200],
      ['stock', 'AAA', 5, 600],
    ]);
    expect(report.rows[0]).toMatchObject({ asset_class: null, close: null, price_currency: null, price_date: null });
  });

  it('by broker values every broker as a scope of its own, so their cost does not add up to the totals of one pool, with the stocks as parts', () => {
    const { reports, ibkr, freedom, buy, sell, close, stock } = investmentSetup();
    buy(10, 100, { date: '2025-01-10' });
    buy(10, 200, { date: '2025-02-10', broker_id: freedom.id });
    sell(10, 150, { date: '2025-03-10' });
    buy(2, 50, { stock: 'AAA' });
    stock('VT', { currency: 'EUR' });
    stock('AAA', { currency: 'EUR' });
    close('VT', '2025-12-31', 210);
    close('AAA', '2025-12-31', 50);
    const report = unwrap(reports.holdings({ ...YEAR, group_by: 'broker' }));
    expect(report.rows.map((row) => [row.key, row.name, row.cost_basis, row.market_value, row.quantity])).toEqual([
      [String(freedom.id), 'Freedom Finance', 2000, 2100, null],
      [String(ibkr.id), 'Interactive Brokers', 100, 100, null],
    ]);
    expect(report.totals).toMatchObject({ cost_basis: 1500 + 100, market_value: 2200 });
    expect(report.rows[0].weight).toBeCloseTo((2100 / 2200) * 100);
    expect(report.rows[1].parts.map((part) => [part.group, part.name, part.quantity, part.cost_basis])).toEqual([
      ['stock', 'AAA', 2, 100],
    ]);
  });

  it('a row has what its group did in the period; a service commission is in no stock and in no asset class', () => {
    const { reports, ibkr, freedom, buy, sell, dividend, commission, tax, close, stock } = investmentSetup();
    const trade = buy(10, 100);
    stock('VT', { currency: 'EUR' });
    close('VT', '2025-12-31', 100);
    sell(2, 120, { date: '2025-07-10' });
    buy(1, 100, { date: '2024-07-10' });
    const paid = dividend(50);
    tax(5, { dividend_id: paid.id });
    tax(1, { investment_id: trade.id });
    commission(3, { investment_id: trade.id });
    commission(4, { type: 'broker', institution_id: ibkr.id });
    const other = buy(5, 100, { stock: 'AAA', broker_id: freedom.id });
    commission(2, { investment_id: other.id });
    const dividends = (gross: number, taxes: number) => ({
      gross,
      taxes,
      commissions: 0,
      net: gross - taxes,
      count: gross === 0 ? 0 : 1,
    });
    const activity = (row: {
      buys: number;
      sells: number;
      dividends: unknown;
      taxes: number;
      commissions: number;
    }) => ({
      buys: row.buys,
      sells: row.sells,
      dividends: row.dividends,
      taxes: row.taxes,
      commissions: row.commissions,
    });
    const byStock = unwrap(reports.holdings({ ...YEAR, group_by: 'stock' }));
    expect(byStock.rows.map(activity)).toEqual([
      { buys: 1000, sells: 240, dividends: dividends(50, 5), taxes: 6, commissions: 3 },
      { buys: 500, sells: 0, dividends: dividends(0, 0), taxes: 0, commissions: 2 },
    ]);
    expect(activity(byStock.totals)).toEqual({
      buys: 1500,
      sells: 240,
      dividends: dividends(50, 5),
      taxes: 6,
      commissions: 9,
    });
    const byClass = unwrap(reports.holdings({ ...YEAR, group_by: 'asset_class' }));
    expect(byClass.rows.map(activity)).toEqual([
      { buys: 1500, sells: 240, dividends: dividends(50, 5), taxes: 6, commissions: 5 },
    ]);
    const byBroker = unwrap(reports.holdings({ ...YEAR, group_by: 'broker' }));
    expect(byBroker.rows.map((row) => [row.name, row.commissions])).toEqual([
      ['Interactive Brokers', 7],
      ['Freedom Finance', 2],
    ]);
  });

  it('a position worth less than its cost has a loss and a return below zero, and takes its weight', () => {
    const { reports, buy, close, stock } = investmentSetup();
    buy(10, 100);
    buy(10, 100, { stock: 'AAA' });
    stock('VT', { currency: 'EUR' });
    stock('AAA', { currency: 'EUR' });
    close('VT', '2025-12-31', 80);
    close('AAA', '2025-12-31', 120);
    const [aaa, vt] = unwrap(reports.holdings({ ...YEAR, group_by: 'stock' })).rows;
    expect(aaa.name).toBe('AAA');
    expect(vt).toMatchObject({ unrealized: { gain: -200 }, return_percent: -20, weight: 40 });
  });
});
