import { describe, it, expect } from 'vitest';
import { portfolioSetup, unwrap } from './helpers';

/** The example of the design: two buys and a sale of VT in USD, reported in UAH. */
function designExample() {
  const setup = portfolioSetup();
  const { buy, sell, rate } = setup;
  rate('2026-03-02', 'USD', 'UAH', 40);
  rate('2026-03-03', 'USD', 'UAH', 42);
  rate('2026-03-04', 'USD', 'UAH', 45);
  buy(10, 100, { date: '2026-03-02', original_currency: 'USD' });
  buy(10, 200, { date: '2026-03-03', original_currency: 'USD' });
  sell(5, 250, { date: '2026-03-04', original_currency: 'USD' });
  return setup;
}

describe('PortfolioValuationService: gains', () => {
  it('the realized gain of a sale is its converted proceeds less its share of the cost', () => {
    const { services, buy, sell } = portfolioSetup();
    buy(10, 100, { date: '2026-03-02' });
    sell(4, 150, { date: '2026-03-03' });
    const all = services.portfolio.allTime('2026-03-10', 'EUR');
    expect(all.positions[0]).toMatchObject({ invested: 1000, proceeds: 600, realized: { gain: 200 } });
    expect(all.realized.gain).toBe(200);
  });

  it('a realized gain splits into the part of the price and the part of the rate', () => {
    const { services } = designExample();
    expect(services.portfolio.allTime('2026-03-04', 'UAH').realized).toEqual({
      gain: 25_250,
      price_gain: 22_500,
      fx_gain: 2_750,
    });
  });

  it('an unrealized gain splits the same way at the rate of the valuation day', () => {
    const { services, close, tradedIn, rate } = designExample();
    tradedIn('VT', 'USD');
    close('VT', '2026-03-09', 260);
    rate('2026-03-10', 'USD', 'UAH', 46);
    const snapshot = services.portfolio.snapshot('2026-03-10', 'UAH');
    expect(snapshot).toMatchObject({ cost_basis: 93_000, market_value: 179_400 });
    expect(snapshot.unrealized).toEqual({ gain: 86_400, price_gain: 75_900, fx_gain: 10_500 });
    expect(snapshot.positions[0].unrealized).toEqual(snapshot.unrealized);
  });

  it('the parts are null when the trades of a position are in two currencies, and the gain is still given', () => {
    const { services, buy, sell, rate } = portfolioSetup();
    rate('2026-03-02', 'USD', 'EUR', 0.5);
    buy(10, 100, { date: '2026-03-02' });
    buy(10, 100, { date: '2026-03-02', original_currency: 'USD' });
    sell(10, 100, { date: '2026-03-03' });
    expect(services.portfolio.allTime('2026-03-10', 'EUR').realized).toEqual({
      gain: 250,
      price_gain: null,
      fx_gain: null,
    });
  });

  it('commissions linked to a trade change no cost and no gain', () => {
    const { services, buy, sell } = portfolioSetup();
    const bought = buy(10, 100, { date: '2026-03-02' });
    const sold = sell(4, 150, { date: '2026-03-03' });
    for (const investment_id of [bought.id, sold.id])
      unwrap(
        services.commissions.create({
          date: '2026-03-03',
          original_amount: 5,
          original_currency: 'EUR',
          type: 'broker',
          investment_id,
        }),
      );
    const all = services.portfolio.allTime('2026-03-10', 'EUR');
    expect(all.positions[0]).toMatchObject({ cost_basis: 600, invested: 1000, realized: { gain: 200 } });
  });
});
