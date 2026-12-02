import { describe, it, expect } from 'vitest';
import { portfolioSetup } from './helpers';

describe('PortfolioValuationService.byBroker', () => {
  it('gives every broker with investments its own positions, open and closed, equal to allTime of that broker', () => {
    const { services, ibkr, freedom, buy, sell } = portfolioSetup();
    services.institutions.create({ name: 'Idle Broker', code: 'IDLE', kind: 'broker' });
    buy(10, 100, { date: '2026-01-10' });
    sell(10, 120, { date: '2026-01-20' });
    buy(4, 200, { date: '2026-01-12', broker_id: freedom.id });
    buy(5, 50, { date: '2026-01-13', broker_id: freedom.id, stock: 'AAA' });
    sell(2, 300, { date: '2026-01-14', broker_id: freedom.id });
    const brokers = services.portfolio.byBroker('2026-02-01', 'EUR');
    expect([...brokers.keys()].sort((a, b) => a - b)).toEqual([ibkr.id, freedom.id].sort((a, b) => a - b));
    for (const id of [ibkr.id, freedom.id])
      expect(brokers.get(id)).toEqual(services.portfolio.allTime('2026-02-01', 'EUR', { broker_id: id }));
    expect(brokers.get(ibkr.id)?.positions.map((p) => [p.ticker, p.status])).toEqual([['VT', 'closed']]);
    expect(brokers.get(freedom.id)?.cost_basis).toBe(650);
  });
});
