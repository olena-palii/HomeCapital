import { describe, it, expect, afterEach } from 'vitest';
import { ClientError } from '@services/clients/errors';
import { setOnlineCheck } from '@services/clients/network';
import { unwrap } from '../helpers';
import { newRateService, newRateServiceWithCurrencies, FakeRatesClient, SYNC_NOW, days } from './helpers';

const HEADER = ['date', 'from_currency', 'to_currency', 'rate'];

afterEach(() => setOnlineCheck(() => true));

describe('RateService.syncAll', () => {
  it('syncAll fetches the full range from the start date to yesterday for each unsynced pair', async () => {
    const client = new FakeRatesClient();
    const service = newRateService(() => SYNC_NOW, client);
    const res = unwrap(await service.syncAll());
    expect(client.calls).toHaveLength(12);
    expect(new Set(client.calls.map((c) => `${c.from}..${c.to}`))).toEqual(new Set(['2021-01-01..2021-01-10']));
    expect(client.calls.map((c) => `${c.base}-${c.quotes.join(',')}`)).toContain('UAH-CZK');
    expect(res).toEqual({ inserted: 120, failed: [] });
    expect(service.syncStatus().every((s) => s.synced)).toBe(true);
  });

  it('syncAll skips pairs that are already synced', async () => {
    const client = new FakeRatesClient();
    const service = newRateService(() => SYNC_NOW, client);
    const eurRows = ['USD', 'UAH', 'CZK'].flatMap((to) =>
      days('2021-01-01', '2021-01-10').map((d) => [d, 'EUR', to, '2']),
    );
    service.seed([HEADER, ...eurRows]);
    await service.syncAll();
    expect(client.calls).toHaveLength(9);
    expect(client.calls.some((c) => c.base === 'EUR')).toBe(false);
  });

  it('syncAll inserts only missing dates and never overwrites stored rows', async () => {
    const service = newRateService(() => SYNC_NOW, new FakeRatesClient(() => 9));
    service.import([HEADER, ['2021-01-05', 'EUR', 'USD', '1.2']]);
    const res = unwrap(await service.syncAll());
    expect(res.inserted).toBe(119);
    const kept = service.list({
      from_currency: ['EUR'],
      to_currency: ['USD'],
      date_from: '2021-01-05',
      date_to: '2021-01-05',
    });
    expect(kept.items.map((r) => [r.rate, r.origin])).toEqual([[1.2, 'imported']]);
  });

  it('syncAll stores fetched rows with origin fetched', async () => {
    const service = newRateService(() => SYNC_NOW);
    await service.syncAll();
    expect(new Set(service.list({ size: 1000 }).items.map((r) => r.origin))).toEqual(new Set(['fetched']));
  });

  it('syncAll after adding a new default currency fetches the new pairs', async () => {
    const client = new FakeRatesClient();
    const { service, currencies } = newRateServiceWithCurrencies(() => SYNC_NOW, client);
    await service.syncAll();
    client.calls = [];
    const gbp = currencies.list({ search: 'GBP' }).items.find((c) => c.code === 'GBP')!;
    currencies.favorite(gbp.id);
    await service.syncAll();
    const pairs = client.calls.map((c) => `${c.base}-${c.quotes.join(',')}`).sort();
    expect(pairs).toEqual(
      ['CZK-GBP', 'EUR-GBP', 'GBP-CZK', 'GBP-EUR', 'GBP-UAH', 'GBP-USD', 'UAH-GBP', 'USD-GBP'].sort(),
    );
  });

  it('syncStatus shows a newly added default currency as not synced until the next sync', async () => {
    const { service, currencies } = newRateServiceWithCurrencies(() => SYNC_NOW, new FakeRatesClient());
    await service.syncAll();
    const gbp = currencies.list({ search: 'GBP' }).items.find((c) => c.code === 'GBP')!;
    currencies.favorite(gbp.id);
    expect(service.syncStatus().find((s) => s.code === 'GBP')).toEqual({
      code: 'GBP',
      lastSyncDate: null,
      synced: false,
    });
    await service.syncAll();
    expect(service.syncStatus().find((s) => s.code === 'GBP')?.synced).toBe(true);
  });

  it('syncAll reports failed pairs and still stores the others', async () => {
    const client = new FakeRatesClient();
    client.failFor = (base, quotes) =>
      base === 'EUR' && quotes[0] === 'USD' ? new ClientError('client', 'Bad request') : undefined;
    const service = newRateService(() => SYNC_NOW, client);
    const res = unwrap(await service.syncAll());
    expect(res).toEqual({ inserted: 110, failed: [{ from: 'EUR', to: 'USD', message: 'Bad request' }] });
  });

  it('syncAll in offline mode reports every pair as failed with the same error and makes no calls', async () => {
    const client = new FakeRatesClient();
    const service = newRateService(() => SYNC_NOW, client);
    setOnlineCheck(() => false);
    const res = unwrap(await service.syncAll());
    expect(res.inserted).toBe(0);
    expect(res.failed).toHaveLength(12);
    expect(new Set(res.failed.map((f) => f.message))).toEqual(new Set(['No network connection']));
    expect(client.calls).toHaveLength(0);
  });

  it('syncAll called while already running returns the same result without syncing again', async () => {
    const client = new FakeRatesClient();
    const service = newRateService(() => SYNC_NOW, client);
    const [first, second] = await Promise.all([service.syncAll(), service.syncAll()]);
    expect(second).toEqual(first);
    expect(client.calls).toHaveLength(12);
  });

  it('syncAll waits 1 hour before refetching a pair that came back with gaps', async () => {
    let now = SYNC_NOW;
    const client = new FakeRatesClient((from, to, date) =>
      from === 'EUR' && to === 'USD' && date === '2021-01-05' ? undefined : 1,
    );
    const service = newRateService(() => now, client);
    await service.syncAll();
    client.calls = [];
    now = new Date(SYNC_NOW.getTime() + 10 * 60_000);
    await service.syncAll();
    expect(client.calls).toHaveLength(0);
    now = new Date(SYNC_NOW.getTime() + 61 * 60_000);
    await service.syncAll();
    expect(client.calls.map((c) => `${c.base}-${c.quotes.join(',')}`)).toEqual(['EUR-USD']);
  });
});
