import { describe, it, expect } from 'vitest';
import { portfolioSetup } from './helpers';

describe('PortfolioValuationService.allTime', () => {
  it('lists open and closed positions by ticker with what was invested, received, and gained', () => {
    const { services, buy, sell } = portfolioSetup();
    buy(10, 100, { date: '2026-03-02' });
    sell(10, 120, { date: '2026-03-03' });
    buy(5, 50, { date: '2026-03-04', stock: 'AAA' });
    const all = services.portfolio.allTime('2026-03-10', 'EUR');
    expect(all.positions.map((p) => [p.ticker, p.status, p.quantity, p.invested, p.proceeds, p.realized.gain])).toEqual(
      [
        ['AAA', 'open', 5, 250, 0, 0],
        ['VT', 'closed', 0, 1000, 1200, 200],
      ],
    );
    expect(all).toMatchObject({ as_of: '2026-03-10', invested: 1250, proceeds: 1200, cost_basis: 250 });
    expect(all.realized.gain).toBe(200);
  });
});
