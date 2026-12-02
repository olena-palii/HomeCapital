import { describe, it, expect } from 'vitest';
import { portfolioSetup } from './helpers';

describe('PortfolioValuationService: average cost', () => {
  it('a snapshot holds a bought stock with its quantity, cost, and average cost', () => {
    const { services, buy } = portfolioSetup();
    const bought = buy(10, 100);
    const snapshot = services.portfolio.snapshot('2026-03-10', 'EUR');
    expect(snapshot.as_of).toBe('2026-03-10');
    expect(snapshot.positions).toEqual([
      expect.objectContaining({
        stock_id: bought.stock_id,
        ticker: 'VT',
        status: 'open',
        quantity: 10,
        cost_basis: 1000,
        average_cost: 100,
      }),
    ]);
    expect(snapshot.cost_basis).toBe(1000);
  });

  it('a second buy at another price moves the average, and a sale takes its share of the cost and leaves the average', () => {
    const { services, buy, sell } = portfolioSetup();
    buy(10, 100, { date: '2026-03-02' });
    buy(10, 200, { date: '2026-03-03' });
    expect(services.portfolio.snapshot('2026-03-03', 'EUR').positions[0]).toMatchObject({
      quantity: 20,
      cost_basis: 3000,
      average_cost: 150,
    });
    sell(5, 300, { date: '2026-03-04' });
    expect(services.portfolio.snapshot('2026-03-04', 'EUR').positions[0]).toMatchObject({
      quantity: 15,
      cost_basis: 2250,
      average_cost: 150,
    });
  });

  it('a position sold out is closed and not in a snapshot, and a later buy starts a new average', () => {
    const { services, buy, sell } = portfolioSetup();
    buy(10, 100, { date: '2026-03-02' });
    sell(10, 120, { date: '2026-03-03' });
    expect(services.portfolio.snapshot('2026-03-03', 'EUR').positions).toEqual([]);
    buy(5, 300, { date: '2026-03-04' });
    expect(services.portfolio.snapshot('2026-03-04', 'EUR').positions[0]).toMatchObject({
      quantity: 5,
      cost_basis: 1500,
      average_cost: 300,
    });
  });

  it('a buy and a sale of one day count the buy first; an investment after the day is not counted', () => {
    const { services, buy, sell } = portfolioSetup();
    sell(10, 120, { date: '2026-03-02' });
    buy(10, 100, { date: '2026-03-02' });
    buy(4, 100, { date: '2026-03-05' });
    const snapshot = services.portfolio.snapshot('2026-03-04', 'EUR');
    expect(snapshot.positions).toEqual([]);
    expect(snapshot.oversold).toEqual([]);
  });

  it('a sale of more than is held sells what is held and names the rest in oversold', () => {
    const { services, buy, sell } = portfolioSetup();
    const bought = buy(5, 100, { date: '2026-03-02' });
    sell(8, 150, { date: '2026-03-03' });
    const all = services.portfolio.allTime('2026-03-10', 'EUR');
    expect(all.oversold).toEqual([{ stock_id: bought.stock_id, ticker: 'VT', date: '2026-03-03', quantity: 3 }]);
    expect(all.positions[0]).toMatchObject({ status: 'closed', quantity: 0, cost_basis: 0, proceeds: 1200 });
    expect(all.realized.gain).toBe(250);
  });

  it('with every broker the buys of all brokers are one pool; with one broker only its investments count', () => {
    const { services, ibkr, freedom, buy } = portfolioSetup();
    buy(10, 100, { broker_id: ibkr.id });
    buy(10, 200, { broker_id: freedom.id });
    expect(services.portfolio.snapshot('2026-03-10', 'EUR').positions[0]).toMatchObject({
      quantity: 20,
      average_cost: 150,
    });
    expect(services.portfolio.snapshot('2026-03-10', 'EUR', { broker_id: ibkr.id }).positions[0]).toMatchObject({
      quantity: 10,
      average_cost: 100,
    });
  });

  it('a trade without a rate counts as 0 and is named in unconverted', () => {
    const { services, buy } = portfolioSetup();
    buy(10, 100);
    buy(10, 50, { original_currency: 'GBP' });
    const snapshot = services.portfolio.snapshot('2026-03-10', 'EUR');
    expect(snapshot.positions[0]).toMatchObject({ quantity: 20, cost_basis: 1000 });
    expect(snapshot.unconverted).toEqual({ count: 1, currencies: ['GBP'] });
  });
});
