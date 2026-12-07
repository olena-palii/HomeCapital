import { describe, it, expect, vi } from 'vitest';
import { ClientError } from '@services/clients/errors';
import { createServices } from '@services';
import type { RateService } from '@services';
import { memoryDb } from '@db';
import { unwrap } from '../helpers';
import { newExpenseServices, categoryId } from '../expenses/helpers';
import { newRateService, FakeRatesClient, SYNC_NOW, days } from './helpers';

/** Weekend days of the history 2021-01-01..2021-01-10. */
const WEEKEND = ['2021-01-02', '2021-01-03', '2021-01-09', '2021-01-10'];

/** A source with rates on working days only. */
const workingDays = () => new FakeRatesClient((_from, _to, date) => (WEEKEND.includes(date) ? undefined : 1.5));

const DEFAULTS = ['EUR', 'USD', 'UAH', 'CZK'];

/** Seeds one rate per day of every directed default pair over the dates. */
function seedDefaults(service: RateService, dates: string[]) {
  const rows = DEFAULTS.flatMap((from) =>
    DEFAULTS.filter((to) => to !== from).flatMap((to) => dates.map((d) => [d, from, to, '1'])),
  );
  service.seed([['date', 'from_currency', 'to_currency', 'rate'], ...rows]);
}

function status(service: RateService, code: string) {
  return service.syncStatus().currencies.find((s) => s.code === code)?.status;
}

describe('RateService sync coverage of default pairs', () => {
  it('a default currency whose pairs the source answers on working days only is synced after a sync', async () => {
    const client = workingDays();
    const service = newRateService(() => SYNC_NOW, client);
    await service.syncAll();
    expect(status(service, 'EUR')).toBe('synced');

    client.calls = [];
    await service.syncAll();
    expect(client.calls).toEqual([]);
  });

  it('a pair the source answered without any rate stays missing and is not fetched or syncing again', async () => {
    const unknown = (from: string, to: string) => [from, to].includes('UAH') && [from, to].includes('CZK');
    const client = new FakeRatesClient((from, to) => (unknown(from, to) ? undefined : 1.5));
    const service = newRateService(() => SYNC_NOW, client);
    await service.syncAll();
    expect(status(service, 'CZK')).toBe('missing');

    client.calls = [];
    let changes = 0;
    service.onSyncChanged(() => changes++);
    await service.syncAll();
    expect(client.calls).toEqual([]);
    expect(changes).toBe(0);
    expect(status(service, 'CZK')).toBe('missing');
  });

  it('the next day a sync asks a covered pair only for the last 3 covered days and yesterday', async () => {
    let now = SYNC_NOW;
    const client = workingDays();
    const service = newRateService(() => now, client);
    await service.syncAll();

    client.calls = [];
    now = new Date(2021, 0, 12, 12, 0, 0);
    await service.syncAll();
    expect(client.calls).toHaveLength(12);
    expect(new Set(client.calls.map((c) => `${c.from}..${c.to}`))).toEqual(new Set(['2021-01-08..2021-01-11']));
    expect(status(service, 'EUR')).toBe('synced');
  });

  it('a failed fetch leaves the pair outdated and the next sync asks for the same range again', async () => {
    let now = SYNC_NOW;
    const client = workingDays();
    const service = newRateService(() => now, client);
    await service.syncAll();

    now = new Date(2021, 0, 12, 12, 0, 0);
    client.failFor = (base, quotes) =>
      base === 'EUR' && quotes.includes('USD') ? new ClientError('server', 'down') : undefined;
    await service.syncAll();
    expect(status(service, 'EUR')).toBe('outdated');

    client.calls = [];
    client.failFor = () => undefined;
    await service.syncAll();
    expect(client.calls).toEqual([{ base: 'EUR', quotes: ['USD'], from: '2021-01-08', to: '2021-01-11' }]);
    expect(status(service, 'EUR')).toBe('synced');
  });

  it('a pair without coverage is asked only after its rates without a gap from the start, and is synced after', async () => {
    const client = workingDays();
    const service = newRateService(() => SYNC_NOW, client);
    seedDefaults(service, days('2021-01-01', '2021-01-06'));
    await service.syncAll();
    expect(client.calls).toHaveLength(12);
    expect(new Set(client.calls.map((c) => `${c.from}..${c.to}`))).toEqual(new Set(['2021-01-04..2021-01-10']));
    expect(status(service, 'EUR')).toBe('synced');
  });

  it('a pair with a gap and no coverage is asked once from the end of its gapless start, or for the whole period', async () => {
    const gap = workingDays();
    const withGap = newRateService(() => SYNC_NOW, gap);
    seedDefaults(withGap, [...days('2021-01-01', '2021-01-04'), '2021-01-07']);
    await withGap.syncAll();
    expect(new Set(gap.calls.map((c) => `${c.from}..${c.to}`))).toEqual(new Set(['2021-01-02..2021-01-10']));
    gap.calls = [];
    await withGap.syncAll();
    expect(gap.calls).toEqual([]);

    const late = workingDays();
    const lateStart = newRateService(() => SYNC_NOW, late);
    seedDefaults(lateStart, days('2021-01-04', '2021-01-08'));
    await lateStart.syncAll();
    expect(new Set(late.calls.map((c) => `${c.from}..${c.to}`))).toEqual(new Set(['2021-01-01..2021-01-10']));
  });

  it('a record before the period start makes a sync ask covered pairs only for the days before their coverage', async () => {
    const client = workingDays();
    const services = newExpenseServices(() => SYNC_NOW, client);
    const category_id = categoryId(services);
    unwrap(services.expenses.create({ date: '2021-01-05', original_amount: 1, original_currency: 'EUR', category_id }));
    await vi.waitFor(() => expect(services.rates.syncStatus().syncing).toBe(false));
    await services.rates.syncAll();

    client.calls = [];
    unwrap(services.expenses.create({ date: '2020-12-30', original_amount: 1, original_currency: 'EUR', category_id }));
    await vi.waitFor(() => expect(services.rates.syncStatus().syncing).toBe(false));
    await services.rates.syncAll();
    expect(client.calls).toHaveLength(12);
    expect(new Set(client.calls.map((c) => `${c.from}..${c.to}`))).toEqual(new Set(['2020-01-01..2020-12-31']));
    expect(status(services.rates, 'EUR')).toBe('synced');
  });

  it('a pair with a rate for every day of the period is synced without any request', async () => {
    const client = workingDays();
    const service = newRateService(() => SYNC_NOW, client);
    seedDefaults(service, days('2021-01-01', '2021-01-10'));
    expect(status(service, 'EUR')).toBe('synced');
    await service.syncAll();
    expect(client.calls).toEqual([]);
  });

  it('deleting a rate of a covered pair, whatever its origin, makes the next sync ask again for its range', async () => {
    const client = workingDays();
    const service = newRateService(() => SYNC_NOW, client);
    service.import([
      ['date', 'from_currency', 'to_currency', 'rate'],
      ['2021-01-05', 'EUR', 'USD', '1.2'],
    ]);
    await service.syncAll();
    const imported = service.list({
      from_currency: ['EUR'],
      to_currency: ['USD'],
      date_from: '2021-01-05',
      date_to: '2021-01-05',
    });
    unwrap(service.batchDelete(imported.items.map((r) => r.id)));
    expect(status(service, 'EUR')).toBe('outdated');

    client.calls = [];
    await service.syncAll();
    expect(client.calls).toEqual([{ base: 'EUR', quotes: ['USD'], from: '2021-01-01', to: '2021-01-10' }]);
    expect(status(service, 'EUR')).toBe('synced');
  });
});

describe('RateService sync coverage of non-default currencies', () => {
  /** Adds a PLN expense on the date, in the category Food. */
  function addPln(services: ReturnType<typeof newExpenseServices>, date: string) {
    const food = services.categories.list({ search: 'Food' }).items[0]?.id ?? categoryId(services);
    unwrap(services.expenses.create({ date, original_amount: 1, original_currency: 'PLN', category_id: food }));
  }

  it('a record on a day without a rate is synced after a sync stores the last rate before it', async () => {
    const client = workingDays();
    const services = newExpenseServices(() => SYNC_NOW, client);
    await services.rates.syncAll();
    addPln(services, '2021-01-09');
    await vi.waitFor(() => expect(services.rates.syncStatus().syncing).toBe(false));
    await services.rates.syncAll();
    expect(status(services.rates, 'PLN')).toBe('synced');

    client.calls = [];
    await services.rates.syncAll();
    expect(client.calls).toEqual([]);
  });

  it('an investment in a currency that is not default is a record a sync fetches the rates of', async () => {
    const client = workingDays();
    const services = createServices(memoryDb(), client, () => SYNC_NOW);
    await services.rates.syncAll();
    expect(status(services.rates, 'PLN')).toBeNull();
    const broker = unwrap(services.institutions.create({ name: 'Interactive Brokers', code: 'IBKR', kind: 'broker' }));
    unwrap(
      services.investments.create({
        date: '2021-01-08',
        broker_id: broker.id,
        stock: 'CDR',
        operation: 'buy',
        quantity: 1,
        original_amount: 100,
        original_currency: 'PLN',
      }),
    );
    await vi.waitFor(() => expect(services.rates.syncStatus().syncing).toBe(false));
    await services.rates.syncAll();

    expect(status(services.rates, 'PLN')).toBe('synced');
    expect(services.investments.list({ currency: 'EUR' }).items[0].amount).toBe(150);
  });

  it('a record with the rate of another date not asked for yet keeps its currency outdated until a sync asks', async () => {
    const client = workingDays();
    const services = newExpenseServices(() => SYNC_NOW, client);
    await services.rates.syncAll();
    const header = ['date', 'from_currency', 'to_currency', 'rate'];
    services.rates.import([header, ...DEFAULTS.map((to) => ['2021-01-08', 'PLN', to, '0.2'])]);
    client.failFor = (base) => (base === 'PLN' ? new ClientError('unreachable', 'down') : undefined);
    addPln(services, '2021-01-09');
    await vi.waitFor(() => expect(services.rates.syncStatus().syncing).toBe(false));
    expect(status(services.rates, 'PLN')).toBe('outdated');

    client.failFor = () => undefined;
    await services.rates.syncAll();
    expect(status(services.rates, 'PLN')).toBe('synced');
  });

  it('a covered day with a conversion without a rate keeps its currency missing, and is not asked again', async () => {
    const client = new FakeRatesClient((from, to) => ([from, to].includes('PLN') ? undefined : 1.5));
    const services = newExpenseServices(() => SYNC_NOW, client);
    addPln(services, '2021-01-05');
    await vi.waitFor(() => expect(services.rates.syncStatus().syncing).toBe(false));
    await services.rates.syncAll();
    expect(status(services.rates, 'PLN')).toBe('missing');

    client.calls = [];
    await services.rates.syncAll();
    expect(client.calls).toEqual([]);
  });

  it('one request per pair: a failed pair does not stop the others, and only the pairs that answered are covered', async () => {
    const client = new FakeRatesClient();
    const services = newExpenseServices(() => SYNC_NOW, client);
    await services.rates.syncAll();
    client.failFor = (base, quotes) =>
      base === 'PLN' && quotes.includes('CZK') ? new ClientError('server', 'down') : undefined;
    client.calls = [];
    addPln(services, '2021-01-05');
    await vi.waitFor(() => expect(services.rates.syncStatus().syncing).toBe(false));
    const asked = client.calls.filter((c) => c.base === 'PLN').map((c) => `${c.quotes.join(',')} ${c.from}..${c.to}`);
    expect(new Set(asked)).toEqual(new Set(DEFAULTS.map((to) => `${to} 2021-01-05..2021-01-05`)));

    client.failFor = () => undefined;
    client.calls = [];
    await services.rates.syncAll();
    expect(client.calls).toEqual([{ base: 'PLN', quotes: ['CZK'], from: '2021-01-05', to: '2021-01-05' }]);
    expect(status(services.rates, 'PLN')).toBe('synced');
  });

  it('a new default currency is asked for every day of the records, and covered pairs are not asked again', async () => {
    const client = new FakeRatesClient();
    const services = newExpenseServices(() => SYNC_NOW, client);
    addPln(services, '2021-01-03');
    addPln(services, '2021-01-07');
    await vi.waitFor(() => expect(services.rates.syncStatus().syncing).toBe(false));
    await services.rates.syncAll();

    client.calls = [];
    const gbp = services.currencies.list({ search: 'GBP' }).items.find((c) => c.code === 'GBP')!;
    services.currencies.favorite(gbp.id);
    await vi.waitFor(() => expect(status(services.rates, 'GBP')).toBe('synced'));
    await vi.waitFor(() => expect(services.rates.syncStatus().syncing).toBe(false));
    expect(client.calls.filter((c) => c.base === 'PLN')).toEqual([
      { base: 'PLN', quotes: ['GBP'], from: '2021-01-03', to: '2021-01-07' },
    ]);
    expect(status(services.rates, 'PLN')).toBe('synced');
  });

  it('the last rate before the asked day is stored but does not cover the days between them', async () => {
    const client = workingDays();
    const services = newExpenseServices(() => SYNC_NOW, client);
    await services.rates.syncAll();
    addPln(services, '2021-01-10');
    await vi.waitFor(() => expect(services.rates.syncStatus().syncing).toBe(false));
    expect(status(services.rates, 'PLN')).toBe('synced');

    client.failFor = (base) => (base === 'PLN' ? new ClientError('unreachable', 'down') : undefined);
    addPln(services, '2021-01-09');
    await vi.waitFor(() => expect(services.rates.syncStatus().syncing).toBe(false));
    expect(status(services.rates, 'PLN')).toBe('outdated');

    client.failFor = () => undefined;
    client.calls = [];
    await services.rates.syncAll();
    expect(new Set(client.calls.map((c) => `${c.base} ${c.from}..${c.to}`))).toEqual(
      new Set(['PLN 2021-01-09..2021-01-09']),
    );
    expect(status(services.rates, 'PLN')).toBe('synced');
  });
});
