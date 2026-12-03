import { describe, it, expect } from 'vitest';
import { portfolioSetup } from './helpers';

describe('PortfolioValuationService: valuation', () => {
  it('a position is valued at the latest close on or before the day, converted from the trading currency of the stock, and carries the day of that close', () => {
    const { services, buy, close, tradedIn, rate } = portfolioSetup();
    buy(10, 100);
    tradedIn('VT', 'USD');
    close('VT', '2026-03-05', 120);
    close('VT', '2026-03-09', 130);
    close('VT', '2026-03-11', 999);
    rate('2026-03-10', 'USD', 'EUR', 0.8);
    const snapshot = services.portfolio.snapshot('2026-03-10', 'EUR');
    expect(snapshot.positions[0]).toMatchObject({
      close: 130,
      price_date: '2026-03-09',
      price_currency: 'USD',
      market_value: 1040,
      unrealized: { gain: 40 },
    });
    expect(snapshot).toMatchObject({ cost_basis: 1000, market_value: 1040, missing_prices: [] });
  });

  it('a day before the first close is valued at that close when it is at most 10 days later, and carries its day', () => {
    const { services, buy, close, tradedIn } = portfolioSetup();
    buy(10, 100);
    tradedIn('VT', 'EUR');
    close('VT', '2026-03-13', 120);
    close('VT', '2026-03-14', 999);
    const snapshot = services.portfolio.snapshot('2026-03-03', 'EUR');
    expect(snapshot.positions[0]).toMatchObject({ close: 120, price_date: '2026-03-13', market_value: 1200 });
    expect(snapshot.missing_prices).toEqual([]);
  });

  it('a day more than 10 days before the first close has no price', () => {
    const { services, buy, close, tradedIn } = portfolioSetup();
    buy(10, 100);
    tradedIn('VT', 'EUR');
    close('VT', '2026-03-14', 120);
    const snapshot = services.portfolio.snapshot('2026-03-03', 'EUR');
    expect(snapshot.missing_prices.map((one) => [one.ticker, one.reason])).toEqual([['VT', 'missing_price']]);
    expect(snapshot.market_value).toBe(0);
  });

  it('a position worth less than its cost has an unrealized loss', () => {
    const { services, buy, close, tradedIn } = portfolioSetup();
    buy(10, 100);
    tradedIn('VT', 'EUR');
    close('VT', '2026-03-09', 90);
    expect(services.portfolio.snapshot('2026-03-10', 'EUR')).toMatchObject({
      market_value: 900,
      unrealized: { gain: -100 },
    });
  });

  it('a position without a close, of an unverified stock without a close, of a stock without a trading currency, or without a rate is worth 0 and named with its reason', () => {
    const { services, buy, close, tradedIn } = portfolioSetup();
    buy(1, 100, { stock: 'AAA' });
    buy(1, 100, { stock: 'BBB' });
    buy(1, 100, { stock: 'CCC' });
    buy(1, 100, { stock: 'DDD' });
    tradedIn('AAA', 'USD');
    services.stocks.markUnverified(tradedIn('BBB', 'USD').id);
    close('CCC', '2026-03-09', 100);
    tradedIn('DDD', 'GBP');
    close('DDD', '2026-03-09', 100);
    const snapshot = services.portfolio.snapshot('2026-03-10', 'EUR');
    expect(snapshot.missing_prices.map((one) => [one.ticker, one.reason])).toEqual([
      ['AAA', 'missing_price'],
      ['BBB', 'unverified'],
      ['CCC', 'missing_currency'],
      ['DDD', 'missing_rate'],
    ]);
    expect(snapshot.positions.map((position) => position.market_value)).toEqual([0, 0, 0, 0]);
    expect(snapshot.market_value).toBe(0);
  });

  it('an unverified stock with a close entered by hand is valued', () => {
    const { services, buy, close, tradedIn } = portfolioSetup();
    buy(10, 100);
    services.stocks.markUnverified(tradedIn('VT', 'EUR').id);
    close('VT', '2026-03-09', 110);
    const snapshot = services.portfolio.snapshot('2026-03-10', 'EUR');
    expect(snapshot).toMatchObject({ market_value: 1100, missing_prices: [] });
  });
});
