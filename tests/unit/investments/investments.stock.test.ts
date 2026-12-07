import { describe, it, expect, vi } from 'vitest';
import { unwrap } from '../helpers';
import { newInvestmentServices, addInvestment, ibkrId } from './helpers';
import { FakePricesClient, newPriceServices } from '../stock-prices/helpers';
import type { PriceServices } from '../stock-prices/helpers';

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
      original_amount: 1,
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

describe('InvestmentService and the sync of prices', () => {
  const settled = (services: PriceServices) =>
    vi.waitFor(() => expect(services.stockPrices.syncStatus().syncing).toBe(false));
  const buy = {
    date: '2026-03-12',
    stock: 'VT',
    operation: 'buy',
    quantity: 1,
    original_amount: 100,
    original_currency: 'USD',
  };

  it('a create, an update, a bulk update, and an import start a sync when a stock with investments is not synced', async () => {
    const client = new FakePricesClient();
    const services = newPriceServices(client);
    const broker_id = services.institutions.choices(['broker'])[0].id;

    const created = unwrap(services.investments.create({ ...buy, broker_id }));
    await settled(services);
    expect(client.calls).toEqual([{ ticker: 'VT', from: '2026-03-12', to: '2026-03-14' }]);

    unwrap(services.investments.update(created.id, { date: '2026-03-10' }));
    await settled(services);
    expect(client.calls[1]).toEqual({ ticker: 'VT', from: '2026-03-10', to: '2026-03-11' });

    unwrap(services.investments.batchUpdate([created.id], { date: '2026-03-08' }));
    await settled(services);
    expect(client.calls[2]).toEqual({ ticker: 'VT', from: '2026-03-08', to: '2026-03-09' });

    services.investments.import([
      ['date', 'broker', 'stock', 'operation', 'quantity', 'original_amount', 'original_currency'],
      ['2026-03-13', 'IBKR', 'BNDX', 'buy', '1', '50', 'USD'],
    ]);
    await settled(services);
    expect(client.calls[3]).toEqual({ ticker: 'BNDX', from: '2026-03-13', to: '2026-03-14' });
  });

  it('a write starts no sync when every stock with investments is synced or unverified', async () => {
    const client = new FakePricesClient();
    client.unknown.add('NOPE');
    const services = newPriceServices(client);
    const broker_id = services.institutions.choices(['broker'])[0].id;
    unwrap(services.investments.create({ ...buy, broker_id }));
    unwrap(services.investments.create({ ...buy, broker_id, stock: 'NOPE' }));
    await settled(services);

    client.calls = [];
    const listener = vi.fn();
    services.stockPrices.onSyncChanged(listener);
    unwrap(services.investments.create({ ...buy, broker_id, date: '2026-03-13' }));
    await Promise.resolve();

    expect(client.calls).toEqual([]);
    expect(listener).not.toHaveBeenCalled();
  });
});
