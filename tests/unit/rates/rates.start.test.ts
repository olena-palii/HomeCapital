import { describe, it, expect, vi } from 'vitest';
import { createServices, startServices } from '@services';
import { memoryDb } from '@db';
import { ClientError } from '@services/clients/errors';
import { unwrap } from '../helpers';
import { FakeRatesClient, SYNC_NOW } from './helpers';

const now = () => SYNC_NOW;

function status(services: ReturnType<typeof createServices>, code: string) {
  return services.rates.syncStatus().currencies.find((s) => s.code === code)?.status;
}

describe('startServices', () => {
  it('fetches the rates that records written before the app was closed still lack', async () => {
    const db = memoryDb();
    // The app was closed before the rates arrived: the request never got an answer.
    const closed = new FakeRatesClient();
    closed.failFor = () => new ClientError('unreachable', 'closed');
    const before = createServices(db, closed, now);
    const category = unwrap(before.categories.create({ name: 'Food' })).id;
    unwrap(
      before.expenses.create({
        date: '2021-01-05',
        original_amount: 1,
        original_currency: 'PLN',
        category_id: category,
      }),
    );
    await vi.waitFor(() => expect(before.rates.syncStatus().syncing).toBe(false));

    const after = createServices(db, new FakeRatesClient(), now);
    expect(status(after, 'PLN')).toBe('missing');
    await startServices(after);
    expect(status(after, 'PLN')).toBe('synced');
  });

  it('fetches the days of the default pairs that passed since the last sync', async () => {
    const db = memoryDb();
    const before = createServices(db, new FakeRatesClient(), () => new Date(2021, 0, 6, 12));
    const category = unwrap(before.categories.create({ name: 'Food' })).id;
    unwrap(
      before.expenses.create({
        date: '2021-01-05',
        original_amount: 1,
        original_currency: 'EUR',
        category_id: category,
      }),
    );
    await vi.waitFor(() => expect(before.rates.syncStatus().syncing).toBe(false));
    await before.rates.syncAll();

    const after = createServices(db, new FakeRatesClient(), now);
    expect(status(after, 'EUR')).toBe('outdated');
    await startServices(after);
    expect(status(after, 'EUR')).toBe('synced');
  });
});
