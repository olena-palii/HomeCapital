import { describe, it, expect } from 'vitest';
import { portfolioSetup } from './helpers';

const FEBRUARY = { from: '2026-02-01', to: '2026-02-28' };

describe('PortfolioValuationService.periodSummary', () => {
  it('has the totals of the day before it and of its last day, its buys, its sales, and the net added, below zero when more was sold', () => {
    const { services, buy, sell, close, tradedIn } = portfolioSetup();
    buy(10, 100, { date: '2026-01-10' });
    buy(10, 200, { date: '2026-02-05' });
    sell(15, 200, { date: '2026-02-20' });
    tradedIn('VT', 'EUR');
    close('VT', '2026-01-30', 110);
    close('VT', '2026-02-27', 210);
    expect(services.portfolio.periodSummary(FEBRUARY, 'EUR')).toMatchObject({
      period: FEBRUARY,
      start: { cost_basis: 1000, market_value: 1100 },
      end: { cost_basis: 750, market_value: 1050 },
      buys: 2000,
      sells: 3000,
      net_added: -1000,
    });
  });

  it('the realized gain of a period is of its sales only, with the cost of buys made before it', () => {
    const { services, buy, sell } = portfolioSetup();
    buy(10, 100, { date: '2026-01-05' });
    sell(2, 150, { date: '2026-01-10' });
    sell(3, 200, { date: '2026-02-10' });
    expect(services.portfolio.periodSummary(FEBRUARY, 'EUR').realized.gain).toBe(300);
  });

  it('counts its trades in total and by broker', () => {
    const { services, ibkr, freedom, buy, sell } = portfolioSetup();
    buy(10, 100, { date: '2026-01-05' });
    buy(10, 100, { date: '2026-02-05' });
    sell(5, 120, { date: '2026-02-10' });
    buy(2, 50, { date: '2026-02-11', broker_id: freedom.id });
    const summary = services.portfolio.periodSummary(FEBRUARY, 'EUR');
    expect(summary.trade_count).toBe(3);
    expect(summary.by_broker).toEqual([
      { broker_id: ibkr.id, buys: 1000, sells: 600, trade_count: 2 },
      { broker_id: freedom.id, buys: 100, sells: 0, trade_count: 1 },
    ]);
  });

  it('has the cost and the value of the end of each month, the last one of its last day', () => {
    const { services, buy, close, tradedIn } = portfolioSetup();
    buy(10, 100, { date: '2025-11-20' });
    buy(10, 200, { date: '2025-12-10' });
    tradedIn('VT', 'EUR');
    close('VT', '2025-11-28', 110);
    close('VT', '2025-12-31', 210);
    close('VT', '2026-01-19', 220);
    expect(services.portfolio.periodSummary({ from: '2025-11-15', to: '2026-01-20' }, 'EUR').months).toEqual([
      { date: '2025-11-30', cost_basis: 1000, market_value: 1100 },
      { date: '2025-12-31', cost_basis: 3000, market_value: 4200 },
      { date: '2026-01-20', cost_basis: 3000, market_value: 4400 },
    ]);
  });

  it('counts the stocks and the brokers with an open position on its last day, each broker on its own', () => {
    const { services, freedom, buy, sell } = portfolioSetup();
    buy(10, 100, { date: '2026-01-10' });
    buy(5, 100, { date: '2026-01-10', stock: 'AAA' });
    buy(5, 100, { date: '2026-01-10', stock: 'BBB', broker_id: freedom.id });
    buy(3, 100, { date: '2026-01-10', stock: 'AAA', broker_id: freedom.id });
    sell(5, 100, { date: '2026-02-10', stock: 'BBB', broker_id: freedom.id });
    sell(4, 100, { date: '2026-02-10', stock: 'AAA', broker_id: freedom.id });
    expect(services.portfolio.periodSummary(FEBRUARY, 'EUR').held).toEqual({ stocks: 2, brokers: 1 });
    expect(services.portfolio.periodSummary({ from: '2026-01-01', to: '2026-01-31' }, 'EUR').held).toEqual({
      stocks: 3,
      brokers: 2,
    });
  });
});
