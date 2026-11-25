import { describe, it, expect } from 'vitest';
import { unwrap } from '../helpers';
import { newInvestmentServices, addInvestment, ibkrId } from './helpers';

const tickers = (services: ReturnType<typeof newInvestmentServices>) => services.stocks.choices().map((s) => s.ticker);

describe('InvestmentService stock', () => {
  it('the ticker vt points at the stored stock VT; a ticker no stock has adds the stock', () => {
    const services = newInvestmentServices();
    const vt = unwrap(services.stocks.create({ ticker: 'VT', asset_class: 'equities' }));

    const investment = addInvestment(services, { stock: ' vt ' });
    expect(investment).toMatchObject({ stock_id: vt.id, stock: 'VT' });
    expect(tickers(services)).toEqual(['VT']);

    const edited = unwrap(services.investments.update(investment.id, { stock: 'bndx' }));
    expect(edited.stock).toBe('BNDX');
    expect(
      services.stocks.choices().map(({ ticker, asset_class, currency }) => [ticker, asset_class, currency]),
    ).toEqual([
      ['BNDX', null, null],
      ['VT', 'equities', null],
    ]);
  });

  it('an investment that fails to save adds no stock', () => {
    const services = newInvestmentServices();
    const input = {
      date: '2026-03-10',
      broker_id: ibkrId(services),
      operation: 'buy',
      quantity: 1,
      price: 1,
      original_currency: 'USD',
    };

    expect(services.investments.create({ ...input, stock: 'AAPL', quantity: 0 }).ok).toBe(false);
    expect(services.investments.create({ ...input, stock: 'BRK B' })).toMatchObject({
      ok: false,
      issues: [{ field: 'stock', message: 'Invalid stock: BRK B. Expected format: AAPL' }],
    });
    expect(services.investments.create(input)).toMatchObject({
      ok: false,
      issues: [{ field: 'stock', message: 'Stock is required' }],
    });
    const stored = addInvestment(services);
    expect(services.investments.update(stored.id, { stock: 'MSFT', original_currency: 'XXX' }).ok).toBe(false);

    expect(tickers(services)).toEqual(['VT']);
  });

  it('a list row carries the current asset class of its stock', () => {
    const services = newInvestmentServices();
    const investment = addInvestment(services);
    expect(services.investments.list({ currency: 'EUR' }).items[0].asset_class).toBeNull();

    unwrap(services.stocks.update(investment.stock_id, { asset_class: 'reit' }));

    expect(services.investments.list({ currency: 'EUR' }).items[0].asset_class).toBe('reit');
  });

  it('an asset class sent with an investment is not written to the stock', () => {
    const services = newInvestmentServices();
    const investment = addInvestment(services, { asset_class: 'bonds' });
    expect(services.stocks.get(investment.stock_id)?.asset_class).toBeNull();
  });
});
