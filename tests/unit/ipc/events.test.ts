import { describe, expect, it, vi } from 'vitest';
import { forwardEvents } from '@ipc/events';
import { unwrap } from '../helpers';
import { ClientError } from '@services/clients/errors';
import { createServices } from '@services';
import { memoryDb } from '@db';
import { FakeRatesClient, HeldClient, SYNC_NOW } from '../rates/helpers';
import { newServices } from './helpers';
import { FakePricesClient, newPriceServices, addBuy, addPrice } from '../stock-prices/helpers';
import {
  connect as connectBank,
  operation as bankOperation,
  secondsOf as bankSeconds,
  setup as setupBank,
} from '../bank-connections/helpers';

function newEvents() {
  const services = newServices();
  const sent: string[] = [];
  forwardEvents(services, (channel) => sent.push(channel));
  return { services, sent };
}

async function withEurRecordAndEveryRateStillToDownload(today: Date, clientAfterTheWrite = new FakeRatesClient()) {
  const client = clientAfterTheWrite;
  const services = createServices(memoryDb(), client, () => today);
  const failFor = client.failFor;
  const failTheSyncTheExpenseStarts = () => new ClientError('unreachable', 'down');
  client.failFor = failTheSyncTheExpenseStarts;
  const category_id = unwrap(services.categories.create({ name: 'Food' })).id;
  unwrap(services.expenses.create({ date: '2021-01-05', original_amount: 1, original_currency: 'EUR', category_id }));
  if (client instanceof HeldClient) await client.release();
  await vi.waitFor(() => expect(services.rates.isSyncing()).toBe(false));
  client.failFor = failFor;
  return services;
}

describe('forwardEvents', () => {
  it('sends data-changed after rates are written', () => {
    const { services, sent } = newEvents();
    unwrap(services.rates.create({ date: '2026-03-01', from_currency: 'EUR', to_currency: 'USD', rate: 1.1 }));
    expect(sent).toEqual(['data-changed']);
  });

  it('sends sync-changed when a sync starts and when it ends', async () => {
    const services = await withEurRecordAndEveryRateStillToDownload(SYNC_NOW);
    const sent: string[] = [];
    forwardEvents(services, (channel) => sent.push(channel));
    await services.rates.syncAll();
    expect(sent.filter((c) => c === 'sync-changed')).toEqual(['sync-changed', 'sync-changed']);
  });

  it('rates a sync writes send one data-changed, after the sync ends', async () => {
    const services = await withEurRecordAndEveryRateStillToDownload(SYNC_NOW);
    const sent: string[] = [];
    forwardEvents(services, (channel) => sent.push(channel));
    await services.rates.syncAll();
    expect(sent).toEqual(['sync-changed', 'sync-changed', 'data-changed']);
  });

  it('a rate written while a sync runs is announced once, when the sync ends', async () => {
    const client = new HeldClient();
    const services = await withEurRecordAndEveryRateStillToDownload(SYNC_NOW, client);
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
    const backgroundDownloadEndedSoItAnnouncesNothingLater = () => expect(services.rates.isSyncing()).toBe(false);
    await vi.waitFor(backgroundDownloadEndedSoItAnnouncesNothingLater);
    const seen: (number | null | undefined)[] = [];
    forwardEvents(services, () => seen.push(services.expenses.list({ currency: 'EUR' }).items[0].amount));
    unwrap(services.rates.create({ date: '2026-03-01', from_currency: 'USD', to_currency: 'EUR', rate: 0.9 }));
    expect(seen).toEqual([9]);
  });

  it('sends price-sync-changed when a price download starts and ends, and prices-changed once it stored prices', async () => {
    const services = newPriceServices(new FakePricesClient());
    const sent: string[] = [];
    forwardEvents(services, (channel) => sent.push(channel));

    addBuy(services, 'VT', '2026-03-12');
    await vi.waitFor(() => expect(services.stockPrices.syncStatus().syncing).toBe(false));

    expect(sent.filter((c) => c.startsWith('price'))).toEqual([
      'price-sync-changed',
      'price-sync-changed',
      'prices-changed',
    ]);
  });

  it('a price written by hand sends no prices-changed: the page that wrote it loads again itself', () => {
    const services = newPriceServices(new FakePricesClient());
    const sent: string[] = [];
    forwardEvents(services, (channel) => sent.push(channel));

    addPrice(services);

    expect(sent).toEqual([]);
  });

  it('a sync that stored no price sends no prices-changed', async () => {
    const client = new FakePricesClient(() => undefined);
    const services = newPriceServices(client);
    const sent: string[] = [];
    forwardEvents(services, (channel) => sent.push(channel));

    addBuy(services, 'VT', '2026-03-12');
    await vi.waitFor(() => expect(client.calls).toHaveLength(1));
    await vi.waitFor(() => expect(services.stockPrices.syncStatus().syncing).toBe(false));

    expect(sent).not.toContain('prices-changed');
  });

  it('a resync of a currency sends one data-changed, after its download ends', async () => {
    const services = await withEurRecordAndEveryRateStillToDownload(SYNC_NOW);
    await services.rates.syncAll();
    const sent: string[] = [];
    forwardEvents(services, (channel) => sent.push(channel));

    services.rates.resync('EUR');
    expect(sent).toContain('sync-changed');
    expect(sent).not.toContain('data-changed');
    await vi.waitFor(() => expect(services.rates.isSyncing()).toBe(false));

    expect(sent.filter((c) => c === 'data-changed')).toHaveLength(1);
    expect(sent[sent.length - 1]).toBe('data-changed');
  });

  it('a resync of a stock sends one prices-changed, after its download ends, also when nothing was downloaded', async () => {
    const services = newPriceServices(new FakePricesClient());
    addBuy(services, 'VT', '2026-03-12');
    addPrice(services, { stock: 'IAU' });
    await vi.waitFor(() => expect(services.stockPrices.isSyncing()).toBe(false));
    const sent: string[] = [];
    forwardEvents(services, (channel) => sent.push(channel));

    services.stockPrices.resync(services.stocks.findByTicker('VT')!.id);
    expect(sent).toContain('price-sync-changed');
    expect(sent).not.toContain('prices-changed');
    await vi.waitFor(() => expect(services.stockPrices.isSyncing()).toBe(false));
    expect(sent.filter((c) => c === 'prices-changed')).toHaveLength(1);
    expect(sent[sent.length - 1]).toBe('prices-changed');

    sent.length = 0;
    services.stockPrices.resync(services.stocks.findByTicker('IAU')!.id);
    await vi.waitFor(() => expect(services.stockPrices.isSyncing()).toBe(false));
    expect(sent).toEqual(['price-sync-changed', 'price-sync-changed', 'prices-changed']);
  });
});

describe('forwardEvents of bank connections', () => {
  it('sends bank-sync-changed for a change of a connection, and data-changed for a written transaction', async () => {
    const { services, bank, clock } = setupBank();
    const sent: string[] = [];
    forwardEvents(services, (channel) => sent.push(channel));
    await connectBank(services);
    expect(sent).toContain('bank-sync-changed');
    expect(sent).not.toContain('data-changed');
    clock.now = new Date('2026-12-22T12:00:00Z');
    bank.operationsOf = () => [bankOperation({ time: bankSeconds('2026-12-18T10:00:00Z') })];
    sent.length = 0;

    await services.bankConnections.syncDue();

    expect(sent.filter((channel) => channel === 'data-changed')).toEqual(['data-changed']);
    expect(sent).toContain('bank-sync-changed');
  });
});
