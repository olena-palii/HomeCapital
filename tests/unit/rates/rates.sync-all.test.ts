import { describe, it, expect, afterEach, vi } from 'vitest';
import { ClientError } from '@services/clients/errors';
import { setOnlineCheck } from '@services/clients/network';
import { unwrap } from '../helpers';
import { newRateService, newRateServiceWithCurrencies, FakeRatesClient, HeldClient, SYNC_NOW, days } from './helpers';
import { newExpenseServices, categoryId } from '../expenses/helpers';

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
    expect(
      service
        .syncStatus()
        .currencies.filter((s) => s.status !== null)
        .every((s) => s.status === 'synced'),
    ).toBe(true);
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
    expect(service.syncStatus().currencies.find((s) => s.code === 'GBP')?.status).not.toBe('synced');
    await service.syncAll();
    expect(service.syncStatus().currencies.find((s) => s.code === 'GBP')?.status).toBe('synced');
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
});

describe('RateService.syncAll with records', () => {
  /** An expense in EUR on 2021-01-05: the default pairs need rates from 2021-01-01. */
  function addRecord(services: ReturnType<typeof newExpenseServices>) {
    const record = { date: '2021-01-05', original_amount: 1, original_currency: 'EUR' };
    unwrap(services.expenses.create({ ...record, category_id: categoryId(services) }));
  }

  it('also fetches the rates records in non-default currencies lack, one request per default currency', async () => {
    const client = new FakeRatesClient();
    client.failFor = (base) => (base === 'PLN' ? new ClientError('server', 'down') : undefined);
    const services = newExpenseServices(() => SYNC_NOW, client);
    const category_id = categoryId(services);
    for (const date of ['2021-01-03', '2021-01-07']) {
      unwrap(services.expenses.create({ date, original_amount: 1, original_currency: 'PLN', category_id }));
    }
    // The background fetch after the writes fails; syncAll asks again.
    await vi.waitFor(() => expect(client.calls.some((c) => c.base === 'PLN')).toBe(true));
    client.failFor = () => undefined;
    client.calls = [];
    await services.rates.syncAll();
    expect(client.calls.filter((c) => c.base === 'PLN')).toEqual(
      ['EUR', 'USD', 'UAH', 'CZK'].map((to) => ({ base: 'PLN', quotes: [to], from: '2021-01-03', to: '2021-01-07' })),
    );
    expect(services.rates.syncStatus().currencies.find((c) => c.code === 'PLN')?.status).toBe('synced');
  });

  it('a currency becoming default starts a sync in the background that fetches its pairs', async () => {
    const client = new FakeRatesClient();
    const services = newExpenseServices(() => SYNC_NOW, client);
    addRecord(services);
    await services.rates.syncAll();
    client.calls = [];
    const gbp = services.currencies.list({ search: 'GBP' }).items.find((c) => c.code === 'GBP')!;
    services.currencies.favorite(gbp.id);
    await vi.waitFor(() =>
      expect(services.rates.syncStatus().currencies.find((c) => c.code === 'GBP')?.status).toBe('synced'),
    );
    expect(client.calls.map((c) => `${c.base}-${c.quotes.join(',')}`)).toContain('GBP-EUR');
  });

  it('a currency becoming default while a sync runs is fetched by that same sync', async () => {
    const client = new HeldClient();
    const services = newExpenseServices(() => SYNC_NOW, client);
    addRecord(services);
    const running = services.rates.syncAll();
    const gbp = services.currencies.list({ search: 'GBP' }).items.find((c) => c.code === 'GBP')!;
    services.currencies.favorite(gbp.id);
    const shared = services.rates.syncAll();
    await client.release();
    expect(unwrap(await running)).toEqual(unwrap(await shared));
    expect(services.rates.syncStatus().currencies.find((c) => c.code === 'GBP')?.status).toBe('synced');
    expect(unwrap(await running).inserted).toBe(20 * 10);
  });

  it('a record of an earlier year added while a sync runs is covered by that same sync', async () => {
    const client = new HeldClient();
    const services = newExpenseServices(() => SYNC_NOW, client);
    addRecord(services);
    const running = services.rates.syncAll();
    const imported = services.expenses.import([
      ['date', 'original_amount', 'original_currency', 'category'],
      ['2020-12-30', '10', 'EUR', 'Food'],
    ]);
    expect(imported).toMatchObject({ imported: 1 });
    await client.release();
    expect(unwrap(await running).inserted).toBe(12 * days('2020-01-01', '2021-01-10').length);
    expect(services.rates.syncStatus().currencies.filter((c) => c.status && c.status !== 'synced')).toEqual([]);
    expect(services.expenses.list({ currency: 'UAH' }).items.map((e) => e.rate_match)).toEqual(['exact', 'exact']);
  });

  it('a currency made default while the rates of other currencies load is fetched by that same sync', async () => {
    const client = new HeldClient();
    const services = newExpenseServices(() => SYNC_NOW, client);
    const record = { date: '2021-01-05', original_amount: 1, original_currency: 'PLN' };
    unwrap(services.expenses.create({ ...record, category_id: categoryId(services) }));
    const running = services.rates.syncAll();
    // The default pairs are answered one by one, until the sync asks for the rates of PLN.
    while (!client.calls.some((c) => c.base === 'PLN')) await client.releaseNext();
    const gbp = services.currencies.list({ search: 'GBP' }).items.find((c) => c.code === 'GBP')!;
    services.currencies.favorite(gbp.id);
    await client.release();
    await running;
    expect(services.rates.syncStatus().currencies.filter((c) => c.status && c.status !== 'synced')).toEqual([]);
  });

  it.each([
    ['fails', new ClientError('server', 'down')],
    ['has no rates', undefined],
  ])('a source that %s is asked once per pair for each start of the period', async (_, error) => {
    const client = new HeldClient(() => undefined);
    client.failFor = () => error;
    const services = newExpenseServices(() => SYNC_NOW, client);
    addRecord(services);
    const running = services.rates.syncAll();
    services.expenses.import([
      ['date', 'original_amount', 'original_currency', 'category'],
      ['2020-12-30', '10', 'PLN', 'Food'],
    ]);
    await client.release();
    expect(unwrap(await running)).toMatchObject({ inserted: 0 });
    const asked = client.calls.filter((c) => c.base !== 'PLN').map((c) => `${c.base}-${c.quotes.join()} ${c.from}`);
    expect(asked).toHaveLength(12 * 2);
    expect(new Set(asked).size).toBe(12 * 2);
  });
});
