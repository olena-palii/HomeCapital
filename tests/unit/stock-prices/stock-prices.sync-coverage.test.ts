import { describe, it, expect, vi } from 'vitest';
import { unwrap } from '../helpers';
import { FakePricesClient, newPriceServices, addBuy, addPrice } from './helpers';
import type { PriceServices } from './helpers';

const settled = (services: PriceServices) =>
  vi.waitFor(() => expect(services.stockPrices.syncStatus().syncing).toBe(false));

function servicesWithMovableClock(client: FakePricesClient) {
  let today = new Date(2026, 2, 15, 12);
  const services = newPriceServices(client, () => today);
  return { services, setToday: (day: number) => (today = new Date(2026, 2, day, 12)) };
}

describe('StockPriceService sync coverage', () => {
  it('a second sync asks only for the days not asked yet plus the last 3 asked days', async () => {
    const client = new FakePricesClient();
    const { services, setToday } = servicesWithMovableClock(client);
    addBuy(services, 'VT', '2026-03-02');
    await services.stockPrices.sync();
    expect(client.calls).toEqual([{ ticker: 'VT', from: '2026-03-02', to: '2026-03-14' }]);

    client.calls = [];
    expect(unwrap(await services.stockPrices.sync()).inserted).toBe(0);
    expect(client.calls).toEqual([]);

    setToday(18);
    expect(unwrap(await services.stockPrices.sync()).inserted).toBe(3);
    expect(client.calls).toEqual([{ ticker: 'VT', from: '2026-03-12', to: '2026-03-17' }]);
  });

  it('a day without a close is not asked again', async () => {
    const client = new FakePricesClient((_, date) => (date === '2026-03-08' ? undefined : 100));
    const { services } = servicesWithMovableClock(client);
    addBuy(services, 'VT', '2026-03-06');
    await services.stockPrices.sync();

    client.calls = [];
    await services.stockPrices.sync();

    expect(client.calls).toEqual([]);
    expect(services.stockPrices.list({ date_from: '2026-03-08', date_to: '2026-03-08' }).total).toBe(0);
  });

  it('never changes a stored price', async () => {
    const client = new FakePricesClient();
    const services = newPriceServices(client);
    addPrice(services, { date: '2026-03-13', close: 55 });
    addBuy(services, 'VT', '2026-03-12');

    expect(unwrap(await services.stockPrices.sync()).inserted).toBe(2);

    expect(services.stockPrices.list({ date_from: '2026-03-13', date_to: '2026-03-13' }).items).toMatchObject([
      { close: 55, origin: 'manual' },
    ]);
  });

  it('deleting a price makes the next sync ask for its day again', async () => {
    const client = new FakePricesClient();
    const services = newPriceServices(client);
    addBuy(services, 'VT', '2026-03-10');
    await services.stockPrices.sync();
    const [price] = services.stockPrices.list({ date_from: '2026-03-12', date_to: '2026-03-12' }).items;

    unwrap(services.stockPrices.delete(price.id));
    client.calls = [];
    expect(unwrap(await services.stockPrices.sync()).inserted).toBe(1);

    expect(client.calls).toEqual([{ ticker: 'VT', from: '2026-03-10', to: '2026-03-14' }]);
  });

  it('an earlier investment added later makes the next sync ask for the days before the asked ones', async () => {
    const client = new FakePricesClient();
    const services = newPriceServices(client);
    addBuy(services, 'VT', '2026-03-10');
    await services.stockPrices.sync();

    client.calls = [];
    addBuy(services, 'VT', '2026-03-05');
    await settled(services);

    expect(client.calls).toEqual([{ ticker: 'VT', from: '2026-03-05', to: '2026-03-09' }]);
    expect(services.stockPrices.list({ size: 50 }).total).toBe(10);
  });
});
