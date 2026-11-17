import { describe, it, expect, vi, afterEach } from 'vitest';
import { ClientError } from '@services/clients/errors';
import { FrankfurterClient } from '@services/clients/rates/frankfurter';
import { resetQueues } from '@services/clients/queue';
import { unwrap } from '../helpers';
import { newRateService, FakeRatesClient, SYNC_NOW, days } from './helpers';

describe('RateService.getRate', () => {
  it('getRate returns a stored rate for the same pair and date without fetching', async () => {
    const client = new FakeRatesClient();
    const service = newRateService(undefined, client);
    unwrap(service.create({ date: '2026-03-10', from_currency: 'USD', to_currency: 'UAH', rate: 41.5 }));
    expect(await service.getRate('USD', 'UAH', '2026-03-10')).toEqual({ ok: true, data: { rate: 41.5 } });
    expect(client.calls).toHaveLength(0);
  });

  it('getRate returns 1 for the same currency', async () => {
    const client = new FakeRatesClient();
    const service = newRateService(undefined, client);
    expect(await service.getRate('EUR', 'EUR', '2026-03-10')).toEqual({ ok: true, data: { rate: 1 } });
    expect(client.calls).toHaveLength(0);
  });

  it('getRate uses yesterday for today and future dates', async () => {
    const client = new FakeRatesClient();
    const service = newRateService(undefined, client);
    unwrap(service.create({ date: '2026-03-14', from_currency: 'USD', to_currency: 'UAH', rate: 41.5 }));
    const results = await Promise.all(['2026-03-15', '2026-12-31'].map((d) => service.getRate('USD', 'UAH', d)));
    expect(results).toEqual([
      { ok: true, data: { rate: 41.5 } },
      { ok: true, data: { rate: 41.5 } },
    ]);
    expect(client.calls).toHaveLength(0);
  });

  it('getRate prefers the direct rate over the inverse', async () => {
    const service = newRateService();
    unwrap(service.create({ date: '2026-03-10', from_currency: 'USD', to_currency: 'UAH', rate: 41.5 }));
    unwrap(service.create({ date: '2026-03-10', from_currency: 'UAH', to_currency: 'USD', rate: 0.025 }));
    expect(await service.getRate('USD', 'UAH', '2026-03-10')).toEqual({ ok: true, data: { rate: 41.5 } });
  });

  it('getRate returns the inverse rate when the direct rate is missing', async () => {
    const client = new FakeRatesClient();
    const service = newRateService(undefined, client);
    unwrap(service.create({ date: '2026-03-10', from_currency: 'UAH', to_currency: 'USD', rate: 0.025 }));
    expect(await service.getRate('USD', 'UAH', '2026-03-10')).toEqual({ ok: true, data: { rate: 40 } });
    expect(client.calls).toHaveLength(0);
  });

  it('getRate returns an issue for an unknown currency or invalid date without fetching', async () => {
    const client = new FakeRatesClient();
    const service = newRateService(undefined, client);
    expect(await service.getRate('XYZ', 'UAH', '2026-03-10')).toEqual({
      ok: false,
      issues: [{ field: 'from_currency', message: 'Unsupported currency: XYZ' }],
    });
    expect(await service.getRate('USD', 'UAH', '10.03.2026')).toEqual({
      ok: false,
      issues: [{ field: 'date', message: 'Invalid date: 10.03.2026. Expected format: YYYY-MM-DD' }],
    });
    expect(client.calls).toHaveLength(0);
  });

  it('getRate runs syncAll when the rate is not stored and returns the synced rate', async () => {
    const service = newRateService(() => SYNC_NOW, new FakeRatesClient(() => 1.17));
    expect(await service.getRate('EUR', 'USD', '2021-01-05')).toEqual({ ok: true, data: { rate: 1.17 } });
    expect(
      service
        .syncStatus()
        .currencies.filter((s) => s.status !== null)
        .every((s) => s.status === 'synced'),
    ).toBe(true);
  });

  it('getRate for a non-default currency makes one targeted request for that date against all defaults and stores the results', async () => {
    const client = new FakeRatesClient(() => 2);
    const service = newRateService(() => SYNC_NOW, client);
    await service.syncAll();
    client.calls = [];
    expect(await service.getRate('GBP', 'UAH', '2021-01-05')).toEqual({ ok: true, data: { rate: 2 } });
    expect(client.calls).toEqual([
      { base: 'GBP', quotes: ['EUR', 'USD', 'UAH', 'CZK'], from: '2021-01-05', to: '2021-01-05' },
    ]);
    expect(service.list({ from_currency: ['GBP'] }).total).toBe(4);
  });

  it('getRate targeted request never replaces a stored rate', async () => {
    const client = new FakeRatesClient(() => 2);
    const service = newRateService(() => SYNC_NOW, client);
    await service.syncAll();
    unwrap(service.create({ date: '2021-01-05', from_currency: 'GBP', to_currency: 'EUR', rate: 0.9 }));
    client.calls = [];
    expect(await service.getRate('GBP', 'UAH', '2021-01-05')).toEqual({ ok: true, data: { rate: 2 } });
    expect(client.calls).toHaveLength(1);
    const gbpEur = service.list({ from_currency: ['GBP'], to_currency: ['EUR'] }).items;
    expect(gbpEur.map((r) => [r.rate, r.origin])).toEqual([[0.9, 'manual']]);
  });

  it('getRate between two non-default currencies adds the to currency to the targeted request', async () => {
    const client = new FakeRatesClient(() => 3);
    const service = newRateService(() => SYNC_NOW, client);
    await service.syncAll();
    client.calls = [];
    expect(await service.getRate('GBP', 'JPY', '2021-01-05')).toEqual({ ok: true, data: { rate: 3 } });
    expect(client.calls).toHaveLength(1);
    expect(client.calls[0]).toMatchObject({ base: 'GBP', from: '2021-01-05', to: '2021-01-05' });
    expect([...client.calls[0].quotes].sort()).toEqual(['CZK', 'EUR', 'JPY', 'UAH', 'USD']);
  });

  it('getRate for an old date of a default pair makes a targeted request for that date', async () => {
    const client = new FakeRatesClient(() => 1.1);
    const service = newRateService(() => SYNC_NOW, client);
    await service.syncAll();
    client.calls = [];
    expect(await service.getRate('EUR', 'USD', '2019-06-03')).toEqual({ ok: true, data: { rate: 1.1 } });
    expect(client.calls).toEqual([
      { base: 'EUR', quotes: ['USD', 'UAH', 'CZK'], from: '2019-06-03', to: '2019-06-03' },
    ]);
  });

  it('getRate does not repeat a targeted request for 1 hour when it returned nothing', async () => {
    let now = SYNC_NOW;
    const client = new FakeRatesClient((from) => (from === 'GBP' ? undefined : 1));
    const service = newRateService(() => now, client);
    await service.syncAll();
    client.calls = [];
    await service.getRate('GBP', 'UAH', '2021-01-05');
    now = new Date(SYNC_NOW.getTime() + 10 * 60_000);
    await service.getRate('GBP', 'UAH', '2021-01-05');
    expect(client.calls).toHaveLength(1);
    now = new Date(SYNC_NOW.getTime() + 61 * 60_000);
    await service.getRate('GBP', 'UAH', '2021-01-05');
    expect(client.calls).toHaveLength(2);
  });
});

describe('RateService.getRate fallback', () => {
  /** Synced service whose source has no GBP rates, so GBP lookups end in the fallback. */
  async function noGbpSource() {
    const client = new FakeRatesClient((from, to) => (from === 'GBP' || to === 'GBP' ? undefined : 1));
    const service = newRateService(() => SYNC_NOW, client);
    await service.syncAll();
    return { service, client };
  }

  it('getRate falls back to the nearest past stored rate when fetching gives nothing', async () => {
    const { service } = await noGbpSource();
    unwrap(service.create({ date: '2021-01-01', from_currency: 'GBP', to_currency: 'UAH', rate: 37 }));
    unwrap(service.create({ date: '2021-01-03', from_currency: 'GBP', to_currency: 'UAH', rate: 38 }));
    unwrap(service.create({ date: '2021-01-06', from_currency: 'GBP', to_currency: 'UAH', rate: 39 }));
    expect(await service.getRate('GBP', 'UAH', '2021-01-05')).toEqual({ ok: true, data: { rate: 38 } });
  });

  it('getRate falls back to the nearest past stored rate when fetching fails', async () => {
    const { service, client } = await noGbpSource();
    client.failFor = () => new ClientError('server', 'HTTP 503');
    unwrap(service.create({ date: '2021-01-03', from_currency: 'GBP', to_currency: 'UAH', rate: 38 }));
    expect(await service.getRate('GBP', 'UAH', '2021-01-05')).toEqual({ ok: true, data: { rate: 38 } });
  });

  it('getRate falls back to the nearest future stored rate when no past rate exists', async () => {
    const { service } = await noGbpSource();
    unwrap(service.create({ date: '2021-01-07', from_currency: 'GBP', to_currency: 'UAH', rate: 39 }));
    unwrap(service.create({ date: '2021-01-09', from_currency: 'GBP', to_currency: 'UAH', rate: 40 }));
    expect(await service.getRate('GBP', 'UAH', '2021-01-05')).toEqual({ ok: true, data: { rate: 39 } });
  });

  it('getRate fallback prefers the direct rate over the inverse on the same date', async () => {
    const { service } = await noGbpSource();
    unwrap(service.create({ date: '2021-01-03', from_currency: 'GBP', to_currency: 'UAH', rate: 38 }));
    unwrap(service.create({ date: '2021-01-03', from_currency: 'UAH', to_currency: 'GBP', rate: 0.025 }));
    expect(await service.getRate('GBP', 'UAH', '2021-01-05')).toEqual({ ok: true, data: { rate: 38 } });
  });

  it('getRate fallback returns the inverse rate when the direct rate is missing', async () => {
    const { service } = await noGbpSource();
    unwrap(service.create({ date: '2021-01-03', from_currency: 'UAH', to_currency: 'GBP', rate: 0.025 }));
    expect(await service.getRate('GBP', 'UAH', '2021-01-05')).toEqual({ ok: true, data: { rate: 40 } });
  });

  it('getRate fallback has no day limit', async () => {
    const { service } = await noGbpSource();
    unwrap(service.create({ date: '2018-06-01', from_currency: 'GBP', to_currency: 'UAH', rate: 35 }));
    expect(await service.getRate('GBP', 'UAH', '2021-01-05')).toEqual({ ok: true, data: { rate: 35 } });
  });

  it('getRate does not store a rate found through the fallback', async () => {
    const { service } = await noGbpSource();
    unwrap(service.create({ date: '2021-01-03', from_currency: 'GBP', to_currency: 'UAH', rate: 38 }));
    await service.getRate('GBP', 'UAH', '2021-01-05');
    const gbp = service.list({ from_currency: ['GBP'] }).items.map((r) => [r.date, r.to_currency, r.rate]);
    expect(gbp).toEqual([['2021-01-03', 'UAH', 38]]);
  });

  it('getRate returns a not-found issue, without throwing, when no rate exists at all', async () => {
    const { service } = await noGbpSource();
    expect(await service.getRate('GBP', 'UAH', '2021-01-05')).toEqual({
      ok: false,
      issues: [{ message: 'No rate for GBP to UAH on 2021-01-05' }],
    });
  });
});

describe('RateService.getRate concurrency', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    resetQueues();
  });

  it('100 concurrent getRate calls for the same missing rate make at most one request per distinct fetch', async () => {
    // Frankfurter-shaped rate 1.25 for every requested quote and day.
    const fetchMock = vi.fn((url: string) => {
      const q = new URL(url).searchParams;
      const rows = days(q.get('from')!, q.get('to')!).flatMap((date) =>
        q
          .get('quotes')!
          .split(',')
          .map((quote) => ({ date, base: q.get('base'), quote, rate: 1.25 })),
      );
      return Promise.resolve(new Response(JSON.stringify(rows), { status: 200 }));
    });
    vi.stubGlobal('fetch', fetchMock);
    const service = newRateService(() => SYNC_NOW, new FrankfurterClient());
    const results = await Promise.all(Array.from({ length: 100 }, () => service.getRate('GBP', 'UAH', '2021-01-05')));
    expect(new Set(results.map((r) => JSON.stringify(r)))).toEqual(
      new Set([JSON.stringify({ ok: true, data: { rate: 1.25 } })]),
    );
    const urls = fetchMock.mock.calls.map(([url]) => url);
    expect(urls).toHaveLength(13);
    expect(new Set(urls).size).toBe(urls.length);
  });
});
