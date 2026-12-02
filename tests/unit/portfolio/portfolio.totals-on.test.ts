import { describe, it, expect } from 'vitest';
import { portfolioSetup } from './helpers';

describe('PortfolioValuationService.totalsOn', () => {
  it('gives the cost, the value, and the unrealized gain on each day asked, oldest first, equal to the snapshot of that day', () => {
    const { services, buy, sell, close, tradedIn } = portfolioSetup();
    buy(10, 100, { date: '2025-11-20' });
    buy(10, 200, { date: '2025-12-10' });
    sell(5, 250, { date: '2026-01-15' });
    tradedIn('VT', 'EUR');
    close('VT', '2025-11-28', 110);
    close('VT', '2025-12-31', 210);
    close('VT', '2026-01-19', 220);
    const days = ['2026-01-31', '2025-10-31', '2025-12-31'];
    const totals = services.portfolio.totalsOn(days, 'EUR');
    expect(totals.map((one) => one.date)).toEqual(['2025-10-31', '2025-12-31', '2026-01-31']);
    for (const one of totals) {
      const { cost_basis, market_value, unrealized } = services.portfolio.snapshot(one.date, 'EUR');
      expect(one).toEqual({ date: one.date, cost_basis, market_value, unrealized });
    }
    expect(totals[1]).toMatchObject({ cost_basis: 3000, market_value: 4200 });
  });

  it('values one broker when a scope is given', () => {
    const { services, freedom, buy } = portfolioSetup();
    buy(10, 100, { date: '2026-01-10' });
    buy(2, 50, { date: '2026-01-11', broker_id: freedom.id });
    expect(services.portfolio.totalsOn(['2026-02-01'], 'EUR', { broker_id: freedom.id })[0].cost_basis).toBe(100);
  });
});
