import { describe, it, expect, vi } from 'vitest';
import type { RateService } from '@services';
import { unwrap } from '../helpers';
import { newExpenseServices, categoryId } from '../expenses/helpers';
import { newRateService, days, SYNC_NOW, HeldClient } from './helpers';

/** Seeds one row per day for each `FROM-TO` pair over the given dates. */
function seedPairs(service: RateService, pairs: string[], dates: string[]) {
  const rows = pairs.flatMap((p) => {
    const [from, to] = p.split('-');
    return dates.map((d) => [d, from, to, '1']);
  });
  service.seed([['date', 'from_currency', 'to_currency', 'rate'], ...rows]);
}

const EUR_PAIRS = ['EUR-USD', 'EUR-UAH', 'EUR-CZK'];

function status(service: RateService, code: string) {
  return service.syncStatus().currencies.find((s) => s.code === code);
}

describe('RateService.syncStatus', () => {
  it('lists every catalog currency, defaults first, not syncing, with no status for a currency without records', () => {
    const service = newRateService(() => SYNC_NOW);
    const result = service.syncStatus();
    expect(result.syncing).toBe(false);
    expect(result.currencies.slice(0, 4).map((c) => c.code)).toEqual(['EUR', 'USD', 'UAH', 'CZK']);
    expect(result.currencies.length).toBeGreaterThan(100);
    expect(result.currencies.every((c) => !c.syncing)).toBe(true);
    expect(status(service, 'GBP')).toEqual({ code: 'GBP', status: null, syncing: false });
  });

  it('a default currency is synced when every pair to the other defaults has a rate for every day', () => {
    const service = newRateService(() => SYNC_NOW);
    seedPairs(service, EUR_PAIRS, days('2021-01-01', '2021-01-10'));
    expect(status(service, 'EUR')).toMatchObject({ status: 'synced', syncing: false });
  });

  it('a default currency is outdated when every pair has rates but a day is missing', () => {
    const hole = newRateService(() => SYNC_NOW);
    seedPairs(hole, ['EUR-USD', 'EUR-UAH'], days('2021-01-01', '2021-01-10'));
    seedPairs(
      hole,
      ['EUR-CZK'],
      days('2021-01-01', '2021-01-10').filter((d) => d !== '2021-01-05'),
    );
    expect(status(hole, 'EUR')?.status).toBe('outdated');

    const lateStart = newRateService(() => SYNC_NOW);
    seedPairs(lateStart, ['EUR-USD', 'EUR-UAH'], days('2021-01-01', '2021-01-10'));
    seedPairs(lateStart, ['EUR-CZK'], days('2021-01-02', '2021-01-10'));
    expect(status(lateStart, 'EUR')?.status).toBe('outdated');

    const noYesterday = newRateService(() => SYNC_NOW);
    seedPairs(noYesterday, ['EUR-USD', 'EUR-UAH'], days('2021-01-01', '2021-01-10'));
    seedPairs(noYesterday, ['EUR-CZK'], days('2021-01-01', '2021-01-09'));
    expect(status(noYesterday, 'EUR')?.status).toBe('outdated');
  });

  it('a default currency is missing when a pair has no rate in either direction, but not with only the inverse', () => {
    const service = newRateService(() => SYNC_NOW);
    seedPairs(service, ['EUR-USD', 'EUR-UAH'], days('2021-01-01', '2021-01-10'));
    expect(status(service, 'EUR')?.status).toBe('missing');
    seedPairs(service, ['CZK-EUR'], ['2021-01-05']);
    expect(status(service, 'EUR')?.status).toBe('outdated');
  });

  it('the status follows the clock on every call', () => {
    let now = SYNC_NOW;
    const service = newRateService(() => now);
    seedPairs(service, EUR_PAIRS, days('2021-01-01', '2021-01-10'));
    expect(status(service, 'EUR')?.status).toBe('synced');
    now = new Date(2021, 0, 12, 12, 0, 0);
    expect(status(service, 'EUR')?.status).toBe('outdated');
  });

  it('the period starts at the earliest record when it is before the history start', () => {
    const services = newExpenseServices(() => SYNC_NOW);
    seedPairs(services.rates, EUR_PAIRS, days('2021-01-01', '2021-01-10'));
    expect(status(services.rates, 'EUR')?.status).toBe('synced');
    unwrap(
      services.expenses.create({
        date: '2020-12-30',
        original_amount: 1,
        original_currency: 'EUR',
        category_id: categoryId(services),
      }),
    );
    expect(status(services.rates, 'EUR')?.status).toBe('outdated');
    seedPairs(services.rates, EUR_PAIRS, ['2020-12-30', '2020-12-31']);
    expect(status(services.rates, 'EUR')?.status).toBe('synced');
  });

  it('noRates is true for a default currency without any rate to another default, false once one is stored', () => {
    const service = newRateService(() => SYNC_NOW);
    expect(status(service, 'CZK')?.noRates).toBe(true);
    seedPairs(service, ['UAH-CZK'], ['2021-01-05']);
    expect(status(service, 'CZK')?.noRates).toBe(false);
    expect(status(service, 'UAH')?.noRates).toBe(false);
    expect(status(service, 'EUR')?.noRates).toBe(true);
  });
});

describe('RateService.syncStatus of non-default currencies with records', () => {
  function addPln(services: ReturnType<typeof newExpenseServices>, date = '2021-01-05') {
    unwrap(
      services.expenses.create({
        date,
        original_amount: 1,
        original_currency: 'PLN',
        category_id: categoryId(services),
      }),
    );
  }

  it('is synced when the records convert exactly into every default currency', () => {
    const services = newExpenseServices(() => SYNC_NOW);
    seedPairs(services.rates, ['PLN-EUR', 'PLN-USD', 'PLN-UAH', 'PLN-CZK'], ['2021-01-05']);
    addPln(services);
    expect(status(services.rates, 'PLN')).toEqual({ code: 'PLN', status: 'synced', syncing: false });
  });

  it('is outdated when a record converts with the rate of another date', () => {
    const services = newExpenseServices(() => SYNC_NOW);
    seedPairs(services.rates, ['PLN-EUR', 'PLN-USD', 'PLN-UAH'], ['2021-01-05']);
    seedPairs(services.rates, ['PLN-CZK'], ['2021-01-04']);
    addPln(services);
    expect(status(services.rates, 'PLN')?.status).toBe('outdated');
  });

  it('is missing when a record converts through a cross rate or not at all', () => {
    const cross = newExpenseServices(() => SYNC_NOW);
    seedPairs(cross.rates, ['PLN-EUR', 'PLN-USD', 'PLN-UAH', 'EUR-CZK'], ['2021-01-05']);
    addPln(cross);
    expect(status(cross.rates, 'PLN')?.status).toBe('missing');

    const none = newExpenseServices(() => SYNC_NOW);
    addPln(none);
    expect(status(none.rates, 'PLN')?.status).toBe('missing');
  });

  it('does not count conversions into a currency that is no longer default', () => {
    const services = newExpenseServices(() => SYNC_NOW);
    seedPairs(services.rates, ['PLN-EUR', 'PLN-USD', 'PLN-UAH'], ['2021-01-05']);
    addPln(services);
    expect(status(services.rates, 'PLN')?.status).toBe('missing');
    const czk = services.currencies.list({ search: 'CZK' }).items.find((c) => c.code === 'CZK')!;
    services.currencies.unfavorite(czk.id);
    expect(status(services.rates, 'PLN')?.status).toBe('synced');
  });
});

describe('RateService.syncStatus while syncing', () => {
  it('marks the currencies of the pairs syncAll fetches, and the overall status, as syncing until it ends', async () => {
    const client = new HeldClient();
    const service = newRateService(() => SYNC_NOW, client);
    seedPairs(
      service,
      ['EUR-USD', 'USD-EUR', 'EUR-UAH', 'UAH-EUR', 'USD-UAH', 'UAH-USD'],
      days('2021-01-01', '2021-01-10'),
    );
    const sync = service.syncAll();
    const during = service.syncStatus();
    expect(during.syncing).toBe(true);
    expect(during.currencies.filter((c) => c.syncing).map((c) => c.code)).toEqual(['EUR', 'USD', 'UAH', 'CZK']);
    await client.release();
    await sync;
    const after = service.syncStatus();
    expect(after.syncing).toBe(false);
    expect(after.currencies.some((c) => c.syncing)).toBe(false);
  });

  it('marks the non-default currency ensure fetches after a write as syncing', async () => {
    const client = new HeldClient();
    const services = newExpenseServices(() => SYNC_NOW, client);
    const codes = ['EUR', 'USD', 'UAH', 'CZK'];
    const allPairs = codes.flatMap((a) => codes.filter((b) => b !== a).map((b) => `${a}-${b}`));
    seedPairs(services.rates, allPairs, days('2021-01-01', '2021-01-10'));
    unwrap(
      services.expenses.create({
        date: '2021-01-05',
        original_amount: 1,
        original_currency: 'PLN',
        category_id: categoryId(services),
      }),
    );
    await vi.waitFor(() => expect(status(services.rates, 'PLN')?.syncing).toBe(true));
    expect(status(services.rates, 'EUR')?.syncing).toBe(false);
    await client.release();
    await vi.waitFor(() => expect(services.rates.syncStatus().syncing).toBe(false));
    expect(status(services.rates, 'PLN')?.status).toBe('synced');
  });

  it('onSyncChanged is called when a download starts and when it ends', async () => {
    const service = newRateService(() => SYNC_NOW);
    const seen: boolean[] = [];
    service.onSyncChanged(() => seen.push(service.syncStatus().syncing));
    await service.syncAll();
    expect(seen).toEqual([true, false]);
    await service.syncAll();
    expect(seen).toEqual([true, false]);
  });
});
