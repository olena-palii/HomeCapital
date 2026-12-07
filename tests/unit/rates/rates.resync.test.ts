import { describe, it, expect, afterEach, vi } from 'vitest';
import { createServices } from '@services';
import { setOnlineCheck } from '@services/clients/network';
import { memoryDb } from '@db';
import { unwrap } from '../helpers';
import { FakeRatesClient, SYNC_NOW } from './helpers';
import type { FetchCall } from './helpers';

afterEach(() => setOnlineCheck(() => true));

type Services = ReturnType<typeof createServices>;

const HEADER = ['date', 'from_currency', 'to_currency', 'rate'];

/** Every service on one in-memory DB; today is 2021-01-11, so with a record of 2021 the history is 2021-01-01..2021-01-10. */
const newServices = (client: FakeRatesClient) => createServices(memoryDb(), client, () => SYNC_NOW);

/** Waits for a sync started in the background to end. */
const settled = (services: Services) => vi.waitFor(() => expect(services.rates.syncStatus().syncing).toBe(false));

/** Every stored rate with the currency on either side. */
const ratesOf = (services: Services, code: string) =>
  services.rates.list({ size: 1000 }).items.filter((r) => r.from_currency === code || r.to_currency === code);

/** The requests as `BASE-QUOTE from..to`, sorted. */
const asked = (calls: FetchCall[]) => calls.map((c) => `${c.base}-${c.quotes.join(',')} ${c.from}..${c.to}`).sort();

/** Adds an expense in EUR on 2021-01-05, so the default pairs need rates from 2021-01-01. */
async function addRecord(services: Services): Promise<void> {
  const category_id = unwrap(services.categories.create({ name: 'Food' })).id;
  unwrap(services.expenses.create({ date: '2021-01-05', original_amount: 1, original_currency: 'EUR', category_id }));
  await settled(services);
}

/** A record of 2021, the default pairs synced at 1.5, an entered USD to EUR rate, and an imported GBP to EUR rate. */
async function synced(services: Services): Promise<void> {
  await addRecord(services);
  await services.rates.syncAll();
  unwrap(services.rates.create({ date: '2021-01-05', from_currency: 'USD', to_currency: 'EUR', rate: 0.8 }));
  services.rates.import([HEADER, ['2021-01-06', 'GBP', 'EUR', '1.1']]);
}

/** Buys 1 share at 100 of a currency on 2021-01-08 and waits for the rates the buy needs. */
async function buy(services: Services, currency: string): Promise<void> {
  const broker = unwrap(services.institutions.create({ name: 'Interactive Brokers', code: 'IBKR', kind: 'broker' }));
  unwrap(
    services.investments.create({
      date: '2021-01-08',
      broker_id: broker.id,
      stock: 'CDR',
      operation: 'buy',
      quantity: 1,
      original_amount: 100,
      original_currency: currency,
    }),
  );
  await settled(services);
  await services.rates.syncAll();
}

describe('RateService resync', () => {
  it('deletes the rates of a default currency on both sides, whatever their source, and fetches its default pairs over the whole period again', async () => {
    const client = new FakeRatesClient();
    const services = newServices(client);
    await synced(services);
    expect(new Set(ratesOf(services, 'EUR').map((r) => r.origin))).toEqual(new Set(['fetched', 'manual', 'imported']));
    client.rateFor = () => 2;
    client.calls = [];

    expect(services.rates.resync('EUR')).toEqual({ ok: true });
    await settled(services);

    const stored = ratesOf(services, 'EUR');
    expect(stored).toHaveLength(60);
    expect(new Set(stored.map((r) => `${r.rate} ${r.origin}`))).toEqual(new Set(['2 fetched']));
    expect(asked(client.calls)).toEqual(
      ['CZK-EUR', 'EUR-CZK', 'EUR-UAH', 'EUR-USD', 'UAH-EUR', 'USD-EUR'].map(
        (pair) => `${pair} 2021-01-01..2021-01-10`,
      ),
    );
  });

  it('keeps the rates of pairs without the currency and does not ask the source for them', async () => {
    const client = new FakeRatesClient();
    const services = newServices(client);
    await synced(services);
    services.rates.import([HEADER, ['2021-01-06', 'GBP', 'USD', '1.3']]);
    const others = () =>
      services.rates
        .list({ size: 1000 })
        .items.filter((r) => r.from_currency !== 'EUR' && r.to_currency !== 'EUR')
        .map((r) => `${r.date} ${r.from_currency}-${r.to_currency} ${r.rate} ${r.origin}`)
        .sort();
    const before = others();
    expect(before).toHaveLength(61);
    client.rateFor = () => 2;
    client.calls = [];

    services.rates.resync('EUR');
    await settled(services);

    expect(others()).toEqual(before);
    expect(client.calls.filter((c) => c.base !== 'EUR' && !c.quotes.includes('EUR'))).toEqual([]);
  });

  it('is refused without a network connection and keeps every rate', async () => {
    const client = new FakeRatesClient();
    const services = newServices(client);
    await synced(services);
    const before = services.rates.list({ size: 1000 }).items;
    client.calls = [];
    setOnlineCheck(() => false);

    expect(services.rates.resync('EUR')).toEqual({ ok: false, issues: [{ message: 'No network connection' }] });

    setOnlineCheck(() => true);
    expect(services.rates.list({ size: 1000 }).items).toEqual(before);
    expect(unwrap(await services.rates.syncAll())).toEqual({ inserted: 0, failed: [] });
    expect(client.calls).toEqual([]);
  });

  it('is refused for a code that is not a currency', async () => {
    const client = new FakeRatesClient();
    const services = newServices(client);
    await synced(services);
    const before = services.rates.list({ size: 1000 }).items;

    expect(services.rates.resync('XXX')).toEqual({ ok: false, issues: [{ message: 'Unsupported currency: XXX' }] });
    expect(services.rates.resync('')).toMatchObject({ ok: false });
    expect(services.rates.list({ size: 1000 }).items).toEqual(before);
  });

  it('deletes the rates of a non-default currency with records and fetches the rates its records lack again', async () => {
    const client = new FakeRatesClient();
    const services = newServices(client);
    await synced(services);
    await buy(services, 'PLN');
    unwrap(services.rates.create({ date: '2021-01-05', from_currency: 'PLN', to_currency: 'EUR', rate: 0.2 }));
    expect(ratesOf(services, 'PLN').map((r) => r.date)).toContain('2021-01-08');
    client.rateFor = () => 2;
    client.calls = [];

    expect(services.rates.resync('PLN')).toEqual({ ok: true });
    await settled(services);

    const stored = ratesOf(services, 'PLN');
    expect(new Set(stored.map((r) => `${r.date} ${r.rate} ${r.origin}`))).toEqual(new Set(['2021-01-08 2 fetched']));
    expect(stored.map((r) => `${r.from_currency}-${r.to_currency}`).sort()).toEqual([
      'PLN-CZK',
      'PLN-EUR',
      'PLN-UAH',
      'PLN-USD',
    ]);
    expect(new Set(client.calls.map((c) => c.base))).toEqual(new Set(['PLN']));
  });

  it('deletes the rates of a currency that needs none and asks the source for nothing', async () => {
    const client = new FakeRatesClient();
    const services = newServices(client);
    await synced(services);
    expect(ratesOf(services, 'GBP')).toHaveLength(1);
    client.calls = [];

    expect(services.rates.resync('GBP')).toEqual({ ok: true });
    await settled(services);

    expect(ratesOf(services, 'GBP')).toEqual([]);
    expect(client.calls).toEqual([]);
  });

  it('has the currency syncing from the call until the download ends', async () => {
    const client = new FakeRatesClient();
    const services = newServices(client);
    await synced(services);
    const syncing = (code: string) => services.rates.syncStatus().currencies.find((c) => c.code === code)!.syncing;
    const seen: boolean[] = [];
    services.rates.onRatesChanged(() => seen.push(syncing('EUR') || syncing('GBP')));

    services.rates.resync('GBP');
    expect(syncing('GBP')).toBe(true);
    await settled(services);
    services.rates.resync('EUR');
    expect(syncing('EUR')).toBe(true);
    await settled(services);

    expect(seen.length).toBeGreaterThan(2);
    expect(new Set(seen)).toEqual(new Set([true]));
    expect([syncing('EUR'), syncing('GBP')]).toEqual([false, false]);
  });

  it('called while a sync runs, fetches the pairs of the currency again after that sync', async () => {
    const client = new FakeRatesClient();
    const services = newServices(client);
    let resynced = false;
    // The last pair of a sync: by then the running sync has tried every pair of EUR.
    client.failFor = (base, quotes) => {
      if (base !== 'CZK' || quotes[0] !== 'UAH' || resynced) return undefined;
      resynced = true;
      client.rateFor = () => 2;
      services.rates.resync('EUR');
      return undefined;
    };

    // The record starts a sync of the default pairs.
    await addRecord(services);
    await services.rates.syncAll();
    await settled(services);

    expect(resynced).toBe(true);
    const stored = ratesOf(services, 'EUR');
    expect(stored).toHaveLength(60);
    expect(new Set(stored.map((r) => r.rate))).toEqual(new Set([2]));
  });

  it('converts the amounts again that were converted with a deleted rate, with the fetched one', async () => {
    const client = new FakeRatesClient();
    const services = newServices(client);
    await synced(services);
    await buy(services, 'USD');
    const inEur = () => services.investments.list({ currency: 'EUR' }).items[0].amount;
    expect(inEur()).toBe(150);
    client.rateFor = () => 2;

    services.rates.resync('USD');
    await settled(services);

    await vi.waitFor(() => expect(inEur()).toBe(200));
  });

  it('asks again for a day whose one-day fetch left the rate missing less than an hour ago', async () => {
    const client = new FakeRatesClient((from, to) => (from === 'GBP' && to === 'PLN' ? undefined : 1.5));
    const services = newServices(client);
    await synced(services);
    expect(await services.rates.getRate('GBP', 'PLN', '2021-01-07')).toMatchObject({ ok: false });
    client.calls = [];
    await services.rates.getRate('GBP', 'PLN', '2021-01-07');
    expect(client.calls).toEqual([]);

    services.rates.resync('GBP');
    await settled(services);
    await services.rates.getRate('GBP', 'PLN', '2021-01-07');

    expect(client.calls.map((c) => `${c.base} ${c.from}..${c.to}`)).toEqual(['GBP 2021-01-07..2021-01-07']);
  });
});
