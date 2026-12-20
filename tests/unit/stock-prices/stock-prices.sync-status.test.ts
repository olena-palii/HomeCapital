import { describe, it, expect, vi } from 'vitest';
import { ClientError } from '@services/clients/errors';
import { unwrap } from '../helpers';
import { FakePricesClient, newPriceServices, addBuy, addPrice } from './helpers';
import type { PriceServices } from './helpers';

const settled = (services: PriceServices) =>
  vi.waitFor(() => expect(services.stockPrices.syncStatus().syncing).toBe(false));

function statusByTicker(services: PriceServices): Record<string, string | null> {
  const tickers = new Map(services.stocks.choices().map((s) => [s.id, s.ticker]));
  return Object.fromEntries(
    services.stockPrices.syncStatus().stocks.map((s) => [tickers.get(s.id) ?? '', s.status] as const),
  );
}

describe('StockPriceService syncStatus', () => {
  it('a stock without investments has no status; one with investments and no price is missing', async () => {
    const client = new FakePricesClient();
    client.failFor = () => new ClientError('server', 'HTTP 503');
    const services = newPriceServices(client);
    unwrap(services.stocks.create({ ticker: 'AAPL' }));
    addPrice(services, { stock: 'IAU' });
    addBuy(services, 'VT', '2026-03-10');
    await settled(services);

    expect(statusByTicker(services)).toEqual({ AAPL: null, IAU: null, VT: 'missing' });
  });

  it('a stock with prices is outdated until the source was asked for every day, then synced', async () => {
    const client = new FakePricesClient();
    client.failFor = () => new ClientError('server', 'HTTP 503');
    const services = newPriceServices(client);
    addBuy(services, 'VT', '2026-03-10');
    await settled(services);
    addPrice(services, { date: '2026-03-10' });
    expect(statusByTicker(services)).toEqual({ VT: 'outdated' });

    client.failFor = () => undefined;
    await services.stockPrices.sync();
    expect(statusByTicker(services)).toEqual({ VT: 'synced' });
  });

  it('a stock whose first price is more than 10 days after its earliest investment is missing, though the source was asked for every day', async () => {
    const services = newPriceServices(new FakePricesClient((_, date) => (date < '2026-03-12' ? undefined : 100)));
    addBuy(services, 'ICOM', '2026-03-01');
    await settled(services);

    expect(services.stockPrices.list({ size: 50 }).items).toHaveLength(3);
    expect(statusByTicker(services)).toEqual({ ICOM: 'missing' });
  });

  it('a stock whose first price is up to 10 days after its earliest investment is synced', async () => {
    const services = newPriceServices(new FakePricesClient((_, date) => (date < '2026-03-11' ? undefined : 100)));
    addBuy(services, 'ICOM', '2026-03-01');
    await settled(services);

    expect(statusByTicker(services)).toEqual({ ICOM: 'synced' });
  });

  it('a synced stock is outdated the next day', async () => {
    let today = new Date(2026, 2, 15, 12);
    const services = newPriceServices(new FakePricesClient(), () => today);
    addBuy(services, 'VT', '2026-03-10');
    await services.stockPrices.sync();
    expect(statusByTicker(services)).toEqual({ VT: 'synced' });

    today = new Date(2026, 2, 16, 12);
    expect(statusByTicker(services)).toEqual({ VT: 'outdated' });
  });

  it('a stock the source does not know is unverified, whatever its prices', async () => {
    const client = new FakePricesClient();
    client.unknown.add('NOPE');
    const services = newPriceServices(client);
    addBuy(services, 'NOPE', '2026-03-10');
    await settled(services);
    addPrice(services, { stock: 'NOPE' });

    expect(statusByTicker(services)).toEqual({ NOPE: 'unverified' });
  });

  it('says which stocks are being downloaded, and tells its listeners when a download starts and ends', async () => {
    const client = new FakePricesClient();
    const services = newPriceServices(client);
    unwrap(services.stocks.create({ ticker: 'AAPL' }));
    const seen: boolean[][] = [];
    services.stockPrices.onSyncChanged(() => {
      const status = services.stockPrices.syncStatus();
      seen.push([status.syncing, ...status.stocks.map((s) => s.syncing)]);
    });

    addBuy(services, 'VT', '2026-03-10');
    await settled(services);

    const aaplWithoutInvestmentsNeverSyncing = false;
    expect(seen).toEqual([
      [true, aaplWithoutInvestmentsNeverSyncing, true],
      [false, aaplWithoutInvestmentsNeverSyncing, false],
    ]);
  });
});
