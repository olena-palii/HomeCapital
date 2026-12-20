import { describe, it, expect, afterEach, vi } from 'vitest';
import { setOnlineCheck } from '@services/clients/network';
import { ClientError } from '@services/clients/errors';
import { unwrap } from '../helpers';
import { FakePricesClient, newPriceServices, addBuy, addPrice } from './helpers';
import type { PriceServices } from './helpers';

afterEach(() => setOnlineCheck(() => true));

const backgroundSyncEnded = (services: PriceServices) =>
  vi.waitFor(() => expect(services.stockPrices.syncStatus().syncing).toBe(false));

const stock = (services: PriceServices, ticker: string) => services.stocks.findByTicker(ticker)!;

const closesOf = (services: PriceServices) =>
  services.stockPrices
    .list({ size: 100, sortBy: 'date', sortOrder: 'asc' })
    .items.map((p) => `${p.date} ${p.stock} ${p.close} ${p.origin}`);

async function icomSyncedWithEnteredPriceOn11thAndImportedOn13th(services: PriceServices): Promise<void> {
  addBuy(services, 'ICOM', '2026-03-11');
  await backgroundSyncEnded(services);
  unwrap(services.stockPrices.batchDelete({}));
  addPrice(services, { stock: 'ICOM', date: '2026-03-11', close: 8 });
  services.stockPrices.import([
    ['date', 'stock', 'close'],
    ['2026-03-13', 'ICOM', '9'],
  ]);
  await services.stockPrices.sync();
}

describe('StockPriceService resync', () => {
  it('deletes the fetched, entered, and imported prices of a synced stock and fetches the whole history again, without a call to sync', async () => {
    const client = new FakePricesClient(() => 7);
    const services = newPriceServices(client);
    await icomSyncedWithEnteredPriceOn11thAndImportedOn13th(services);
    expect(closesOf(services)).toEqual([
      '2026-03-11 ICOM 8 manual',
      '2026-03-12 ICOM 7 fetched',
      '2026-03-13 ICOM 9 imported',
      '2026-03-14 ICOM 7 fetched',
    ]);
    client.closeFor = () => 50;
    client.calls = [];

    expect(services.stockPrices.resync(stock(services, 'ICOM').id)).toEqual({ ok: true });
    await backgroundSyncEnded(services);

    expect(closesOf(services)).toEqual([
      '2026-03-11 ICOM 50 fetched',
      '2026-03-12 ICOM 50 fetched',
      '2026-03-13 ICOM 50 fetched',
      '2026-03-14 ICOM 50 fetched',
    ]);
    expect(client.calls).toEqual([{ ticker: 'ICOM', from: '2026-03-11', to: '2026-03-14' }]);
  });

  it('is refused without a network connection and keeps every price and the asked days', async () => {
    const client = new FakePricesClient(() => 7);
    const services = newPriceServices(client);
    await icomSyncedWithEnteredPriceOn11thAndImportedOn13th(services);
    const before = closesOf(services);
    client.calls = [];
    setOnlineCheck(() => false);

    expect(services.stockPrices.resync(stock(services, 'ICOM').id)).toEqual({
      ok: false,
      issues: [{ message: 'No network connection' }],
    });

    setOnlineCheck(() => true);
    expect(closesOf(services)).toEqual(before);
    expect(unwrap(await services.stockPrices.sync())).toEqual({ inserted: 0, failed: [] });
    expect(client.calls).toEqual([]);
  });

  it('is refused for an unknown stock', () => {
    const services = newPriceServices();

    expect(services.stockPrices.resync(99)).toEqual({ ok: false, issues: [{ message: 'Not found id=99' }] });
  });

  it('deletes the prices of an unverified stock, asks the source for nothing, and keeps it unverified', async () => {
    const client = new FakePricesClient();
    client.unknown.add('ODD');
    const services = newPriceServices(client);
    addBuy(services, 'ODD', '2026-03-11');
    await backgroundSyncEnded(services);
    addPrice(services, { stock: 'ODD', date: '2026-03-11', close: 8 });
    client.unknown.clear();
    client.calls = [];

    expect(services.stockPrices.resync(stock(services, 'ODD').id)).toEqual({ ok: true });
    await backgroundSyncEnded(services);

    expect(closesOf(services)).toEqual([]);
    expect(client.calls).toEqual([]);
    expect(stock(services, 'ODD').status).toBe('unverified');
  });

  it('deletes the prices of a stock without investments and asks the source for nothing', async () => {
    const client = new FakePricesClient();
    const services = newPriceServices(client);
    addPrice(services, { stock: 'IAU' });

    expect(services.stockPrices.resync(stock(services, 'IAU').id)).toEqual({ ok: true });
    await backgroundSyncEnded(services);

    expect(closesOf(services)).toEqual([]);
    expect(client.calls).toEqual([]);
  });

  it('keeps the prices of the other stocks and does not ask the source for them', async () => {
    const client = new FakePricesClient(() => 7);
    const services = newPriceServices(client);
    addBuy(services, 'VT', '2026-03-13');
    await icomSyncedWithEnteredPriceOn11thAndImportedOn13th(services);
    addPrice(services, { stock: 'VT', date: '2026-03-13', close: 3 });
    addPrice(services, { stock: 'IAU', date: '2026-03-10', close: 4 });
    await services.stockPrices.sync();
    const others = () => closesOf(services).filter((close) => !close.includes('ICOM'));
    const before = others();
    expect(before).toEqual(['2026-03-10 IAU 4 manual', '2026-03-13 VT 3 manual', '2026-03-14 VT 7 fetched']);
    client.closeFor = () => 50;
    client.calls = [];

    services.stockPrices.resync(stock(services, 'ICOM').id);
    await backgroundSyncEnded(services);

    expect(others()).toEqual(before);
    expect(new Set(client.calls.map((call) => call.ticker))).toEqual(new Set(['ICOM']));
  });

  it('has the stock syncing from the call until the download ends', async () => {
    const client = new FakePricesClient(() => 7);
    const services = newPriceServices(client);
    await icomSyncedWithEnteredPriceOn11thAndImportedOn13th(services);
    addPrice(services, { stock: 'IAU' });
    const syncing = (ticker: string) =>
      services.stockPrices.syncStatus().stocks.find((s) => s.id === stock(services, ticker).id)!.syncing;
    const seen: boolean[] = [];
    services.stockPrices.onPricesChanged(() => seen.push(syncing('ICOM') || syncing('IAU')));

    services.stockPrices.resync(stock(services, 'ICOM').id);
    expect(syncing('ICOM')).toBe(true);
    await backgroundSyncEnded(services);
    services.stockPrices.resync(stock(services, 'IAU').id);
    expect(syncing('IAU')).toBe(true);
    await backgroundSyncEnded(services);

    expect(seen.length).toBeGreaterThan(2);
    expect(new Set(seen)).toEqual(new Set([true]));
    expect([syncing('ICOM'), syncing('IAU')]).toEqual([false, false]);
  });

  it('called while a sync runs, fetches the stock again after that sync, though the running sync already tried it', async () => {
    const client = new FakePricesClient(() => 7);
    const services = newPriceServices(client);
    const holdBackUntilBothStocksHaveInvestments = () => new ClientError('server', 'HTTP 503');
    client.failFor = holdBackUntilBothStocksHaveInvestments;
    addBuy(services, 'ICOM', '2026-03-12');
    addBuy(services, 'VT', '2026-03-12');
    await backgroundSyncEnded(services);
    client.failFor = () => undefined;
    let resynced = false;
    client.beforeAnswer = (ticker) => {
      if (ticker !== 'VT' || resynced) return;
      resynced = true;
      client.closeFor = (symbol) => (symbol === 'ICOM' ? 50 : 7);
      services.stockPrices.resync(stock(services, 'ICOM').id);
    };

    await services.stockPrices.sync();
    await backgroundSyncEnded(services);

    expect(resynced).toBe(true);
    expect(closesOf(services).filter((close) => close.includes('ICOM'))).toEqual([
      '2026-03-12 ICOM 50 fetched',
      '2026-03-13 ICOM 50 fetched',
      '2026-03-14 ICOM 50 fetched',
    ]);
  });

  it('leaves the stock missing when the download fails after the deletion, and the next sync fetches it', async () => {
    const client = new FakePricesClient(() => 7);
    const services = newPriceServices(client);
    await icomSyncedWithEnteredPriceOn11thAndImportedOn13th(services);
    const status = () => services.stockPrices.syncStatus().stocks.find((s) => s.id === stock(services, 'ICOM').id)!;
    client.failFor = () => new ClientError('server', 'HTTP 503');

    expect(services.stockPrices.resync(stock(services, 'ICOM').id)).toEqual({ ok: true });
    await backgroundSyncEnded(services);
    expect(closesOf(services)).toEqual([]);
    expect(status().status).toBe('missing');

    client.failFor = () => undefined;
    expect(unwrap(await services.stockPrices.sync())).toEqual({ inserted: 4, failed: [] });
    expect(status().status).toBe('synced');
  });
});
