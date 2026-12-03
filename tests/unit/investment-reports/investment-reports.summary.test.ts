import { describe, it, expect } from 'vitest';
import { investmentSetup, unwrap, YEAR } from './helpers';

describe('InvestmentReportService.summary', () => {
  it('has the portfolio of the last day of the period and of the day before it, with the return percent of each and the change of the value', () => {
    const { reports, buy, close, stock } = investmentSetup();
    buy(10, 100, { date: '2024-11-10' });
    buy(10, 150, { date: '2025-06-10' });
    stock('VT', { currency: 'EUR' });
    close('VT', '2024-12-31', 120);
    close('VT', '2025-12-31', 200);
    const summary = unwrap(reports.summary(YEAR));
    expect(summary).toMatchObject({
      period: { from: '2025-01-01', to: '2025-12-31' },
      start: { cost_basis: 1000, market_value: 1200, unrealized: { gain: 200 }, return_percent: 20 },
      end: { cost_basis: 2500, market_value: 4000, unrealized: { gain: 1500 }, return_percent: 60 },
    });
    expect(summary.value_change_percent).toBeCloseTo((4000 / 1200 - 1) * 100);
    expect(summary.structure_percent).toBeCloseTo((2500 / 4000) * 100);
    expect(summary.basis_change_percent).toBeCloseTo((1000 / 2500) * 100);
  });

  it('has no return or change of the value without a start value', () => {
    const { reports, buy } = investmentSetup();
    buy(10, 100);
    const summary = unwrap(reports.summary(YEAR));
    expect(summary.start).toMatchObject({ cost_basis: 0, market_value: 0, return_percent: null });
    expect(summary.value_change_percent).toBeNull();
  });

  it('has the buys, the sells, the net invested, the trades, the realized gain, and the basis change of the period, below zero when more cost was sold than bought', () => {
    const { reports, freedom, buy, sell } = investmentSetup();
    buy(10, 100, { date: '2024-11-10' });
    buy(2, 100, { date: '2025-03-10', broker_id: freedom.id });
    sell(8, 150, { date: '2025-06-10' });
    const down = unwrap(reports.summary(YEAR));
    expect(down).toMatchObject({
      buys: 200,
      sells: 1200,
      net_invested: -1000,
      trade_count: 2,
      realized: { gain: 1200 - 8 * 100 },
      basis_change: 400 - 1000,
    });
    expect(down.basis_change_percent).toBeCloseTo((400 / 1000) * 100);
  });

  it('computes structure_percent as market value of cost basis when the portfolio is at a loss', () => {
    const { reports, buy, close, stock } = investmentSetup();
    buy(10, 100, { date: '2025-02-10' });
    stock('VT', { currency: 'EUR' });
    close('VT', '2025-12-31', 75);
    const summary = unwrap(reports.summary(YEAR));
    expect(summary.end.unrealized.gain).toBe(-250);
    expect(summary.structure_percent).toBeCloseTo((750 / 1000) * 100);
  });

  it('the market gain is the change of the market value less the net invested, so a buy alone gains nothing', () => {
    const { reports, buy, close, stock } = investmentSetup();
    buy(10, 100, { date: '2024-11-10' });
    stock('VT', { currency: 'EUR' });
    close('VT', '2024-12-31', 100);
    buy(10, 100, { date: '2025-06-10' });
    close('VT', '2025-06-10', 100);
    expect(unwrap(reports.summary({ ...YEAR, to: '2025-06-30' })).market_gain).toBe(0);
    close('VT', '2025-12-31', 130);
    expect(unwrap(reports.summary(YEAR)).market_gain).toBe(2600 - 1000 - 1000);
  });

  it('counts the stocks and the brokers held on the last day', () => {
    const { reports, freedom, buy, sell } = investmentSetup();
    buy(10, 100, { date: '2025-01-10' });
    buy(5, 100, { date: '2025-01-10', stock: 'AAA' });
    buy(5, 100, { date: '2025-01-10', stock: 'BBB', broker_id: freedom.id });
    buy(3, 100, { date: '2025-01-10', stock: 'AAA', broker_id: freedom.id });
    sell(5, 100, { date: '2025-02-10', stock: 'BBB', broker_id: freedom.id });
    sell(3, 100, { date: '2025-02-10', stock: 'AAA', broker_id: freedom.id });
    expect(unwrap(reports.summary(YEAR))).toMatchObject({ stocks: 2, brokers: 1 });
  });

  it('passes on the warnings of the portfolio: unconverted, oversold, and missing prices', () => {
    const { reports, buy, sell } = investmentSetup();
    buy(10, 100, { date: '2025-01-10' });
    sell(12, 100, { date: '2025-02-10' });
    buy(5, 100, { date: '2025-03-10', stock: 'AAA' });
    buy(1, 100, { date: '2025-03-10', stock: 'GBX', original_currency: 'GBP' });
    const summary = unwrap(reports.summary(YEAR));
    expect(summary.unconverted).toEqual({ count: 1, currencies: ['GBP'] });
    expect(summary.oversold).toEqual([expect.objectContaining({ ticker: 'VT', date: '2025-02-10', quantity: 2 })]);
    expect(summary.missing_prices.map((missing) => [missing.ticker, missing.reason])).toEqual([
      ['AAA', 'missing_price'],
      ['GBX', 'missing_price'],
    ]);
  });

  it('names an External tax of a dividend without a rate once in unconverted', () => {
    const { reports, dividend, tax } = investmentSetup();
    const paid = dividend(100);
    tax(10, { original_currency: 'GBP', external: true, dividend_id: paid.id });
    expect(unwrap(reports.summary(YEAR)).unconverted).toEqual({ count: 1, currencies: ['GBP'] });
  });
});
