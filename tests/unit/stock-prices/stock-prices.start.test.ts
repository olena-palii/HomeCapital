import { describe, it, expect, vi } from 'vitest';
import { createServices, startServices } from '@services';
import { memoryDb } from '@db';
import { ClientError } from '@services/clients/errors';
import { unwrap } from '../helpers';
import { FakeRatesClient, NOW } from '../rates/helpers';
import { FakePricesClient } from './helpers';

describe('startServices', () => {
  it('syncs the prices after the rates', async () => {
    const db = memoryDb();
    const closedBeforeThePricesArrived = new FakePricesClient();
    closedBeforeThePricesArrived.failFor = () => new ClientError('unreachable', 'closed');
    const before = createServices(
      db,
      new FakeRatesClient(),
      () => NOW,
      undefined,
      undefined,
      closedBeforeThePricesArrived,
    );
    const broker = unwrap(before.institutions.create({ name: 'Interactive Brokers', code: 'IBKR', kind: 'broker' }));
    unwrap(
      before.investments.create({
        date: '2026-03-12',
        broker_id: broker.id,
        stock: 'VT',
        operation: 'buy',
        quantity: 1,
        original_amount: 100,
        original_currency: 'USD',
      }),
    );
    await vi.waitFor(() => expect(before.stockPrices.syncStatus().syncing).toBe(false));

    const order: string[] = [];
    const rates = new FakeRatesClient();
    const fetchRates = rates.fetchRates.bind(rates);
    rates.fetchRates = (...args) => {
      order.push('rates');
      return fetchRates(...args);
    };
    const prices = new FakePricesClient();
    prices.beforeAnswer = () => order.push('prices');
    const after = createServices(db, rates, () => NOW, undefined, undefined, prices);

    await startServices(after);

    expect(after.stockPrices.list().total).toBe(3);
    expect(order[order.length - 1]).toBe('prices');
    expect(order.indexOf('prices')).toBe(order.lastIndexOf('rates') + 1);
  });
});
