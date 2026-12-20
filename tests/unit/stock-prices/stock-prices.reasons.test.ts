import { describe, it, expect } from 'vitest';
import { unwrap } from '../helpers';
import { FakePricesClient, newPriceServices } from './helpers';

describe('StockPriceService reasons', () => {
  it('a download that ends after stop writes nothing, and no sync starts again: stop runs before the database of the service is closed or switched', async () => {
    const client = new FakePricesClient();
    const services = newPriceServices(client);
    unwrap(services.stocks.create({ ticker: 'VT' }));
    const before = services.stockPrices.syncStatus();
    client.beforeAnswer = () => services.stockPrices.stop();
    const broker_id = services.institutions.choices(['broker']).find((i) => i.code === 'IBKR')!.id;
    unwrap(
      services.investments.create({
        date: '2026-03-10',
        broker_id,
        stock: 'VT',
        operation: 'buy',
        quantity: 1,
        original_amount: 100,
        original_currency: 'USD',
      }),
    );

    const result = unwrap(await services.stockPrices.sync());

    expect(before.syncing).toBe(false);
    expect(client.calls).toHaveLength(1);
    expect(result.inserted).toBe(0);
    expect(services.stockPrices.list().items).toEqual([]);
    unwrap(await services.stockPrices.sync());
    expect(client.calls).toHaveLength(1);
  });
});
