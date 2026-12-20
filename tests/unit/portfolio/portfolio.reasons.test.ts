import { describe, it, expect } from 'vitest';
import { portfolioSetup } from './helpers';

describe('PortfolioValuationService reasons', () => {
  it('a position is sold out when only decimals are left: what is left of 0.1 + 0.2 after a sale of 0.3 is nothing', () => {
    const { services, buy, sell } = portfolioSetup();
    buy(0.1, 100, { date: '2026-03-02' });
    buy(0.2, 100, { date: '2026-03-02' });
    sell(0.3, 100, { date: '2026-03-03' });
    expect(services.portfolio.snapshot('2026-03-10', 'EUR').positions).toEqual([]);
    expect(services.portfolio.allTime('2026-03-10', 'EUR').positions[0]).toMatchObject({
      status: 'closed',
      quantity: 0,
    });
  });

  it('the held count takes no more than a broker holds on a sale, as the replay of one broker does: an oversale leaves nothing to take from a later buy', () => {
    const { services, buy, sell } = portfolioSetup();
    buy(5, 100, { date: '2026-02-02' });
    sell(8, 100, { date: '2026-02-03' });
    buy(2, 100, { date: '2026-02-04' });
    expect(services.portfolio.periodSummary({ from: '2026-02-01', to: '2026-02-28' }, 'EUR').held).toEqual({
      stocks: 1,
      brokers: 1,
    });
  });
});
