import { describe, expect, it, vi } from 'vitest';
import { forwardEvents } from '@ipc/events';
import { unwrap } from '../helpers';
import { createServices } from '@services';
import { memoryDb } from '@db';
import { FakeRatesClient, HeldClient, SYNC_NOW } from '../rates/helpers';
import { newServices } from './helpers';

/** Services on an in-memory DB whose events are collected in `sent`. */
function newEvents() {
  const services = newServices();
  const sent: string[] = [];
  forwardEvents(services, (channel) => sent.push(channel));
  return { services, sent };
}

describe('forwardEvents', () => {
  it('sends data-changed after rates are written', () => {
    const { services, sent } = newEvents();
    unwrap(services.rates.create({ date: '2026-03-01', from_currency: 'EUR', to_currency: 'USD', rate: 1.1 }));
    expect(sent).toEqual(['data-changed']);
  });

  it('sends sync-changed when a sync starts and when it ends', async () => {
    const { services, sent } = newEvents();
    await services.rates.syncAll();
    expect(sent.filter((c) => c === 'sync-changed')).toEqual(['sync-changed', 'sync-changed']);
  });

  it('rates a sync writes send one data-changed, after the sync ends', async () => {
    const services = createServices(memoryDb(), new FakeRatesClient(), () => SYNC_NOW);
    const sent: string[] = [];
    forwardEvents(services, (channel) => sent.push(channel));
    await services.rates.syncAll();
    expect(sent).toEqual(['sync-changed', 'sync-changed', 'data-changed']);
  });

  it('a rate written while a sync runs is announced once, when the sync ends', async () => {
    const client = new HeldClient();
    const services = createServices(memoryDb(), client, () => SYNC_NOW);
    const sent: string[] = [];
    forwardEvents(services, (channel) => sent.push(channel));
    const sync = services.rates.syncAll();
    unwrap(services.rates.create({ date: '2021-01-05', from_currency: 'EUR', to_currency: 'GBP', rate: 0.9 }));
    expect(sent).toEqual(['sync-changed']);
    await client.release();
    await sync;
    expect(sent).toEqual(['sync-changed', 'sync-changed', 'data-changed']);
  });

  it('a sync that writes no rate sends no data-changed', async () => {
    const { services, sent } = newEvents();
    await services.rates.syncAll();
    expect(sent).not.toContain('data-changed');
  });

  it('when data-changed is sent, expenses already list the amounts converted with the new rates', async () => {
    const services = newServices();
    const category = unwrap(services.categories.create({ name: 'Food' }));
    unwrap(
      services.expenses.create({
        date: '2026-03-01',
        original_amount: 10,
        original_currency: 'USD',
        category_id: category.id,
      }),
    );
    // The expense starts a background download; rates written while it runs would be announced when it ends.
    await vi.waitFor(() => expect(services.rates.isSyncing()).toBe(false));
    const seen: (number | null | undefined)[] = [];
    forwardEvents(services, () => seen.push(services.expenses.list({ currency: 'EUR' }).items[0].amount));
    unwrap(services.rates.create({ date: '2026-03-01', from_currency: 'USD', to_currency: 'EUR', rate: 0.9 }));
    expect(seen).toEqual([9]);
  });
});
