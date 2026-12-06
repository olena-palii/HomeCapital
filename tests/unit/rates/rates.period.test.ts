import { describe, it, expect } from 'vitest';
import { createServices } from '@services';
import { memoryDb } from '@db';
import { unwrap } from '../helpers';
import { FakeRatesClient } from './helpers';

/** Today is 2026-03-15, so yesterday is 2026-03-14. */
const now = () => new Date(2026, 2, 15, 12, 0, 0);

function setup() {
  const client = new FakeRatesClient();
  const services = createServices(memoryDb(), client, now);
  const category = unwrap(services.categories.create({ name: 'Food' })).id;
  const addExpense = (date: string) =>
    unwrap(services.expenses.create({ date, original_amount: 10, original_currency: 'EUR', category_id: category })).id;
  return { client, services, addExpense };
}

/** The ranges asked for the default pairs, as `from..to`. */
const ranges = (client: FakeRatesClient) => new Set(client.calls.map((c) => `${c.from}..${c.to}`));

describe('RateService: the period of the default pairs', () => {
  it('a sync with no record downloads nothing', async () => {
    const { client, services } = setup();
    const res = unwrap(await services.rates.syncAll());
    expect(client.calls).toEqual([]);
    expect(res.inserted).toBe(0);
  });

  it('with no record no default currency lacks rates', () => {
    const { services } = setup();
    const statuses = services.rates
      .syncStatus()
      .currencies.filter((c) => c.noRates !== undefined)
      .map((c) => c.status);
    expect(statuses.length).toBeGreaterThan(0);
    expect(new Set(statuses)).toEqual(new Set(['synced']));
  });

  it('a sync asks the default pairs from 1 January of the year of the earliest record to yesterday', async () => {
    const { client, services, addExpense } = setup();
    addExpense('2025-06-10');
    await services.rates.syncAll();
    expect(ranges(client)).toEqual(new Set(['2025-01-01..2026-03-14']));
  });

  it('a record of an earlier year moves the start to 1 January of that year', async () => {
    const { client, services, addExpense } = setup();
    addExpense('2025-06-10');
    await services.rates.syncAll();
    client.calls = [];
    addExpense('2023-11-20');
    await services.rates.syncAll();
    expect(client.calls.length).toBeGreaterThan(0);
    expect(new Set(client.calls.map((c) => c.from))).toEqual(new Set(['2023-01-01']));
  });

  it('rates stored before the start stay after a sync', async () => {
    const { services, addExpense } = setup();
    const before = unwrap(
      services.rates.create({ date: '2020-05-05', from_currency: 'EUR', to_currency: 'USD', rate: 1.1 }),
    );
    addExpense('2025-06-10');
    await services.rates.syncAll();
    expect(services.rates.get(before.id)).toMatchObject({ date: '2020-05-05', rate: 1.1 });
  });

  it('after every record is deleted a sync downloads nothing and the stored rates stay', async () => {
    const { client, services, addExpense } = setup();
    const id = addExpense('2025-06-10');
    await services.rates.syncAll();
    const stored = services.rates.list({}).total;
    unwrap(services.expenses.batchDelete([id]));
    client.calls = [];
    await services.rates.syncAll();
    expect(client.calls).toEqual([]);
    expect(services.rates.list({}).total).toBe(stored);
  });

  it('on 1 January a record of that day needs no rate of a default pair yet', async () => {
    const client = new FakeRatesClient();
    const services = createServices(memoryDb(), client, () => new Date(2026, 0, 1, 12, 0, 0));
    const category_id = unwrap(services.categories.create({ name: 'Food' })).id;
    unwrap(
      services.expenses.create({ date: '2026-01-01', original_amount: 10, original_currency: 'EUR', category_id }),
    );

    await services.rates.syncAll();

    const statuses = services.rates
      .syncStatus()
      .currencies.filter((c) => c.noRates !== undefined)
      .map((c) => c.status);
    expect(new Set(statuses)).toEqual(new Set(['synced']));
    expect(client.calls).toEqual([]);
  });
});
