import { describe, it, expect, afterEach, vi } from 'vitest';
import { setOnlineCheck } from '@services/clients/network';
import { ClientError } from '@services/clients/errors';
import { unwrap } from '../helpers';
import { FakePricesClient, newPriceServices, addBuy, addPrice, days } from './helpers';
import type { PriceServices } from './helpers';

afterEach(() => setOnlineCheck(() => true));

const backgroundSyncEnded = (services: PriceServices) =>
  vi.waitFor(() => expect(services.stockPrices.syncStatus().syncing).toBe(false));

const stock = (services: PriceServices, ticker: string) => services.stocks.findByTicker(ticker)!;

const closesOf = (services: PriceServices) =>
  services.stockPrices
    .list({ size: 100, sortBy: 'date', sortOrder: 'asc' })
    .items.map((p) => `${p.date} ${p.close} ${p.origin}`);

describe('StockPriceService sync', () => {
  it('fetches a stock with investments from its earliest investment to yesterday and stores the closes as fetched', async () => {
    const client = new FakePricesClient((_, date) => (date === '2026-03-08' ? undefined : 100));
    const services = newPriceServices(client);
    addBuy(services, 'VT', '2026-03-10');
    addBuy(services, 'VT', '2026-03-06');

    const result = unwrap(await services.stockPrices.sync());

    expect(result).toEqual({ inserted: 8, failed: [] });
    expect(client.calls.map((c) => c.from).sort()[0]).toBe('2026-03-06');
    expect(
      client.calls
        .map((c) => c.to)
        .sort()
        .reverse()[0],
    ).toBe('2026-03-14');
    const prices = services.stockPrices.list({ size: 50, sortBy: 'date', sortOrder: 'asc' }).items;
    expect(prices.map((p) => p.date)).toEqual(days('2026-03-06', '2026-03-14').filter((d) => d !== '2026-03-08'));
    expect(new Set(prices.map((p) => `${p.stock} ${p.close} ${p.origin}`))).toEqual(new Set(['VT 100 fetched']));
  });

  it('asks the source for the sync symbol of a stock that has one, and for the ticker of one that has none', async () => {
    const client = new FakePricesClient();
    const services = newPriceServices(client);
    unwrap(services.stocks.create({ ticker: 'WEBN', sync_symbol: 'WEBN.DE' }));
    addBuy(services, 'WEBN', '2026-03-12');
    addBuy(services, 'VT', '2026-03-12');

    expect(unwrap(await services.stockPrices.sync())).toEqual({ inserted: 6, failed: [] });
    expect(client.calls.map((c) => c.ticker).sort()).toEqual(['VT', 'WEBN.DE']);
    const prices = services.stockPrices.list({ size: 50 }).items;
    expect(new Set(prices.map((p) => p.stock))).toEqual(new Set(['VT', 'WEBN']));
  });

  it('does not fetch a stock with dividends only, or with no records', async () => {
    const client = new FakePricesClient();
    const services = newPriceServices(client);
    unwrap(services.stocks.create({ ticker: 'AAPL' }));
    const broker_id = services.institutions.choices(['broker'])[0].id;
    unwrap(
      services.dividends.create({
        date: '2026-03-10',
        broker_id,
        stock: 'MSFT',
        original_amount: 1,
        original_currency: 'USD',
      }),
    );
    addPrice(services, { stock: 'IAU' });

    expect(unwrap(await services.stockPrices.sync())).toEqual({ inserted: 0, failed: [] });
    expect(client.calls).toEqual([]);
  });

  it('sets the trading currency of a stock that has none, and leaves a set one and an unsupported one', async () => {
    const client = new FakePricesClient();
    client.currencyFor = (ticker) => (ticker === 'ODD' ? 'XXX' : 'USD');
    const services = newPriceServices(client);
    unwrap(services.stocks.create({ ticker: 'VWCE.DE', currency: 'EUR' }));
    for (const ticker of ['VT', 'VWCE.DE', 'ODD']) addBuy(services, ticker, '2026-03-12');

    await services.stockPrices.sync();

    expect(['VT', 'VWCE.DE', 'ODD'].map((ticker) => stock(services, ticker).currency)).toEqual(['USD', 'EUR', null]);
  });

  it('marks a stock the source does not know unverified and skips it later; a new ticker is fetched again', async () => {
    const client = new FakePricesClient();
    client.unknown.add('NOPE');
    const services = newPriceServices(client);
    addBuy(services, 'NOPE', '2026-03-12');
    addBuy(services, 'VT', '2026-03-12');

    const result = unwrap(await services.stockPrices.sync());

    expect(result).toEqual({ inserted: 3, failed: [{ stock: 'NOPE', message: 'Stock not found: NOPE' }] });
    expect(stock(services, 'NOPE').status).toBe('unverified');

    client.calls = [];
    expect(unwrap(await services.stockPrices.sync())).toEqual({ inserted: 0, failed: [] });
    expect(client.calls).toEqual([]);

    const renamed = unwrap(services.stocks.update(stock(services, 'NOPE').id, { ticker: 'IAU' }));
    expect(renamed.status).toBe('ok');
    expect(unwrap(await services.stockPrices.sync()).inserted).toBe(3);
    expect(client.calls.map((c) => c.ticker)).toEqual(['IAU']);
  });

  it('setting or changing the sync symbol of an unverified stock makes it verified, and keeps its prices', async () => {
    const client = new FakePricesClient();
    client.unknown.add('WEBN');
    client.unknown.add('WEBN.F');
    const services = newPriceServices(client);
    addBuy(services, 'WEBN', '2026-03-12');
    addPrice(services, { stock: 'WEBN', date: '2026-03-12', close: 90 });
    await services.stockPrices.sync();
    const webn = stock(services, 'WEBN');
    expect(webn.status).toBe('unverified');

    expect(unwrap(services.stocks.update(webn.id, { sync_symbol: 'WEBN.F' })).status).toBe('ok');
    await services.stockPrices.sync();
    expect(stock(services, 'WEBN').status).toBe('unverified');

    client.calls = [];
    expect(unwrap(services.stocks.update(webn.id, { sync_symbol: 'WEBN.DE' })).status).toBe('ok');
    expect(unwrap(await services.stockPrices.sync())).toEqual({ inserted: 2, failed: [] });
    expect(client.calls.map((c) => c.ticker)).toEqual(['WEBN.DE']);
    const closes = services.stockPrices.list({ size: 50, sortBy: 'date', sortOrder: 'asc' }).items;
    expect(closes.map((p) => `${p.date} ${p.close} ${p.origin}`)).toEqual([
      '2026-03-12 90 manual',
      '2026-03-13 100 fetched',
      '2026-03-14 100 fetched',
    ]);
  });

  it('a new sync symbol on a synced stock replaces its fetched closes with those of the new symbol over the whole range, without a call to sync', async () => {
    const plainTickerIsAnotherSecurityListedOn13th = (date: string) => (date < '2026-03-13' ? undefined : 7);
    const client = new FakePricesClient((ticker, date) =>
      ticker === 'ICOM.L' ? 50 : plainTickerIsAnotherSecurityListedOn13th(date),
    );
    const services = newPriceServices(client);
    addBuy(services, 'ICOM', '2026-03-10');
    await backgroundSyncEnded(services);
    expect(closesOf(services)).toEqual(['2026-03-13 7 fetched', '2026-03-14 7 fetched']);

    client.calls = [];
    unwrap(services.stocks.update(stock(services, 'ICOM').id, { sync_symbol: 'ICOM.L' }));
    await backgroundSyncEnded(services);

    expect(client.calls).toEqual([{ ticker: 'ICOM.L', from: '2026-03-10', to: '2026-03-14' }]);
    expect(closesOf(services)).toEqual(days('2026-03-10', '2026-03-14').map((day) => `${day} 50 fetched`));
  });

  it('a new ticker on a stock without a sync symbol fetches it anew; a new ticker on a stock with one keeps the prices and asks for nothing', async () => {
    const client = new FakePricesClient((ticker) => (ticker === 'VT' ? 1 : 2));
    const services = newPriceServices(client);
    unwrap(services.stocks.create({ ticker: 'WEBN', sync_symbol: 'WEBN.DE' }));
    addBuy(services, 'VT', '2026-03-13');
    addBuy(services, 'WEBN', '2026-03-13');
    await backgroundSyncEnded(services);

    client.calls = [];
    unwrap(services.stocks.update(stock(services, 'VT').id, { ticker: 'VWRA' }));
    unwrap(services.stocks.update(stock(services, 'WEBN').id, { ticker: 'WEBG' }));
    await backgroundSyncEnded(services);

    expect(client.calls).toEqual([{ ticker: 'VWRA', from: '2026-03-13', to: '2026-03-14' }]);
    const prices = services.stockPrices.list({ size: 50, sortBy: 'date', sortOrder: 'asc' }).items;
    expect(prices.map((p) => `${p.stock} ${p.date} ${p.close}`).sort()).toEqual([
      'VWRA 2026-03-13 2',
      'VWRA 2026-03-14 2',
      'WEBG 2026-03-13 2',
      'WEBG 2026-03-14 2',
    ]);
  });

  it('a symbol change keeps the entered and the imported prices of the stock, and the sync does not replace them', async () => {
    const client = new FakePricesClient((ticker) => (ticker === 'ICOM.L' ? 50 : 7));
    const services = newPriceServices(client);
    addBuy(services, 'ICOM', '2026-03-11');
    await backgroundSyncEnded(services);
    unwrap(services.stockPrices.batchDelete({}));
    addPrice(services, { stock: 'ICOM', date: '2026-03-11', close: 8 });
    services.stockPrices.import([
      ['date', 'stock', 'close'],
      ['2026-03-13', 'ICOM', '9'],
    ]);
    await services.stockPrices.sync();
    expect(closesOf(services)).toEqual([
      '2026-03-11 8 manual',
      '2026-03-12 7 fetched',
      '2026-03-13 9 imported',
      '2026-03-14 7 fetched',
    ]);

    unwrap(services.stocks.update(stock(services, 'ICOM').id, { sync_symbol: 'ICOM.L' }));
    await backgroundSyncEnded(services);

    expect(closesOf(services)).toEqual([
      '2026-03-11 8 manual',
      '2026-03-12 50 fetched',
      '2026-03-13 9 imported',
      '2026-03-14 50 fetched',
    ]);
  });

  it('an update that leaves the symbol as it was keeps the prices and asks the source for nothing', async () => {
    const client = new FakePricesClient();
    const services = newPriceServices(client);
    addBuy(services, 'VT', '2026-03-13');
    await backgroundSyncEnded(services);
    const before = closesOf(services);

    client.calls = [];
    unwrap(services.stocks.update(stock(services, 'VT').id, { description: 'World', asset_class: 'equities' }));
    await services.stockPrices.sync();

    expect(client.calls).toEqual([]);
    expect(closesOf(services)).toEqual(before);
  });

  it('a symbol changed while a sync fetches the stock stores nothing of the old symbol, and the same sync fetches the new one', async () => {
    const client = new FakePricesClient((ticker) => (ticker === 'ICOM.L' ? 50 : 7));
    const services = newPriceServices(client);
    unwrap(services.stocks.create({ ticker: 'ICOM' }));
    client.beforeAnswer = (ticker) => {
      if (ticker === 'ICOM') unwrap(services.stocks.update(stock(services, 'ICOM').id, { sync_symbol: 'ICOM.L' }));
    };

    addBuy(services, 'ICOM', '2026-03-13');
    await backgroundSyncEnded(services);

    expect(client.calls.map((c) => c.ticker)).toEqual(['ICOM', 'ICOM.L']);
    expect(closesOf(services)).toEqual(['2026-03-13 50 fetched', '2026-03-14 50 fetched']);
  });

  it('a symbol changed while a sync fetches the stock, whose old symbol the source then does not know, leaves the stock verified and not failed', async () => {
    const client = new FakePricesClient();
    const failTheSyncOfTheBuySoTheStockIsStillToFetch = () => new ClientError('server', 'HTTP 503');
    client.failFor = failTheSyncOfTheBuySoTheStockIsStillToFetch;
    const services = newPriceServices(client);
    addBuy(services, 'ICOM', '2026-03-13');
    await backgroundSyncEnded(services);
    client.failFor = () => undefined;
    client.unknown.add('ICOM');
    client.calls = [];
    client.beforeAnswer = (ticker) => {
      if (ticker === 'ICOM') unwrap(services.stocks.update(stock(services, 'ICOM').id, { sync_symbol: 'ICOM.L' }));
    };

    const result = unwrap(await services.stockPrices.sync());

    expect(result.failed).toEqual([]);
    expect(client.calls.map((c) => c.ticker)).toEqual(['ICOM', 'ICOM.L']);
    expect(stock(services, 'ICOM').status).toBe('ok');
    expect(closesOf(services)).toEqual(['2026-03-13 100 fetched', '2026-03-14 100 fetched']);
  });

  it('a failure lists the stock, leaves it verified, stores the others, and is tried again by the next sync', async () => {
    const client = new FakePricesClient();
    client.failFor = (ticker) => (ticker === 'BNDX' ? new ClientError('server', 'HTTP 503') : undefined);
    const services = newPriceServices(client);
    addBuy(services, 'BNDX', '2026-03-12');
    addBuy(services, 'VT', '2026-03-12');

    expect(unwrap(await services.stockPrices.sync())).toEqual({
      inserted: 3,
      failed: [{ stock: 'BNDX', message: 'HTTP 503' }],
    });
    expect(stock(services, 'BNDX').status).toBe('ok');

    client.failFor = () => undefined;
    expect(unwrap(await services.stockPrices.sync())).toEqual({ inserted: 3, failed: [] });
  });

  it('offline lists every stock as failed and stores nothing', async () => {
    const client = new FakePricesClient();
    const services = newPriceServices(client);
    addBuy(services, 'VT', '2026-03-12');
    await backgroundSyncEnded(services);
    unwrap(services.stockPrices.batchDelete({}));
    setOnlineCheck(() => false);

    const result = unwrap(await services.stockPrices.sync());

    expect(result).toEqual({ inserted: 0, failed: [{ stock: 'VT', message: 'No network connection' }] });
    expect(stock(services, 'VT').status).toBe('ok');
  });

  it('a call while a sync runs returns the result of the running sync', async () => {
    const client = new FakePricesClient();
    const services = newPriceServices(client);
    addBuy(services, 'VT', '2026-03-12');

    const [a, b] = await Promise.all([services.stockPrices.sync(), services.stockPrices.sync()]);

    expect(a).toBe(b);
    expect(client.calls).toHaveLength(1);
  });

  it('a stock that gets an investment while a sync runs is fetched by the same sync', async () => {
    const client = new FakePricesClient();
    const services = newPriceServices(client);
    addBuy(services, 'VT', '2026-03-12');
    let added = false;
    client.beforeAnswer = () => {
      if (added) return;
      added = true;
      addBuy(services, 'BNDX', '2026-03-13');
    };

    const result = unwrap(await services.stockPrices.sync());

    expect(result.inserted).toBe(5);
    expect(client.calls.map((c) => c.ticker)).toEqual(['VT', 'BNDX']);
  });
});

describe('StockPriceService onPricesChanged', () => {
  it('is called with the stocks and days after a create, an update, a delete, and an import', () => {
    const services = newPriceServices();
    const changes: { stock_id: number; date: string }[][] = [];
    services.stockPrices.onPricesChanged((c) => changes.push(c));

    const price = addPrice(services);
    unwrap(services.stockPrices.update(price.id, { close: 1 }));
    unwrap(services.stockPrices.delete(price.id));
    services.stockPrices.import([
      ['date', 'stock', 'close'],
      ['2026-03-09', 'VT', '116.3'],
      ['2026-03-10', 'VT', '116.3'],
    ]);

    const one = [{ stock_id: price.stock_id, date: '2026-03-10' }];
    expect(changes).toEqual([one, one, one, [{ stock_id: price.stock_id, date: '2026-03-09' }, ...one]]);
  });

  it('is called with the days of the closes a symbol change deleted', async () => {
    const client = new FakePricesClient();
    client.unknown.add('VT.X');
    const services = newPriceServices(client);
    addBuy(services, 'VT', '2026-03-13');
    await backgroundSyncEnded(services);
    const changes: { stock_id: number; date: string }[][] = [];
    services.stockPrices.onPricesChanged((c) => changes.push(c));

    const id = stock(services, 'VT').id;
    unwrap(services.stocks.update(id, { sync_symbol: 'VT.X' }));
    await backgroundSyncEnded(services);

    expect(changes).toEqual([
      [
        { stock_id: id, date: '2026-03-13' },
        { stock_id: id, date: '2026-03-14' },
      ],
    ]);
    expect(closesOf(services)).toEqual([]);
  });

  it('is called after a sync that stored prices, and not after a sync that stored none', async () => {
    const services = newPriceServices();
    addBuy(services, 'VT', '2026-03-13');
    await backgroundSyncEnded(services);
    const changes: { stock_id: number; date: string }[][] = [];
    services.stockPrices.onPricesChanged((c) => changes.push(c));

    await services.stockPrices.sync();
    expect(changes).toEqual([]);

    unwrap(services.stockPrices.batchDelete({}));
    changes.length = 0;
    await services.stockPrices.sync();
    const id = stock(services, 'VT').id;
    expect(changes).toEqual([
      [
        { stock_id: id, date: '2026-03-13' },
        { stock_id: id, date: '2026-03-14' },
      ],
    ]);
  });
});
