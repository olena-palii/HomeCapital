import { describe, expect, it, vi } from 'vitest';
import path from 'node:path';
import { openDb, runMigrations } from '@db';
import { createServices, startServices, stopServices } from '@services';
import type { FetchedRate, RatesClient } from '@services/clients/rates/client';
import type { FetchedClose, StockPricesClient } from '@services/clients/stocks/client';
import { log } from '@logger';
import { unwrap } from '../helpers';
import { tempFolder } from '../db/files';

const temp = tempFolder();
const MIGRATIONS = path.join(process.cwd(), 'electron/db/migrations');
const NOW = new Date('2026-03-15T12:00:00');

/** A download that waits until the test answers it. */
function pending<T>() {
  let answer: (value: T) => void = () => undefined;
  let started: () => void = () => undefined;
  const asked = new Promise<void>((resolve) => {
    started = resolve;
  });
  const client = {
    asked,
    answer: (value: T) => answer(value),
    fetch: () => {
      started();
      return new Promise<T>((resolve) => {
        answer = resolve;
      });
    },
  };
  return client;
}

/**
 * A database file with an expense in EUR and a buy of VT, and its services on clients whose downloads wait for the
 * test; `count` reads a table of the file again after the switch.
 */
function setup() {
  const dbPath = path.join(temp.dir, 'data.db');
  runMigrations({ dbPath, migrationsFolder: MIGRATIONS, snapshotsFolder: temp.snapshotsFolder() });
  const rateDownload = pending<FetchedRate[]>();
  const priceDownload = pending<{ currency: string; closes: FetchedClose[] }>();
  const rates: RatesClient = { fetchRates: rateDownload.fetch };
  const prices: StockPricesClient = { fetchCloses: priceDownload.fetch };
  const db = openDb(dbPath);
  const services = createServices(db, rates, () => NOW, undefined, undefined, prices);
  const broker = unwrap(services.institutions.create({ name: 'Broker', kind: 'broker', code: 'BRK' }));
  unwrap(
    services.investments.create({
      date: '2026-03-02',
      broker_id: broker.id,
      stock: 'VT',
      operation: 'buy',
      quantity: 1,
      original_amount: 100,
      original_currency: 'USD',
    }),
  );
  const count = (table: string) => {
    const reopened = openDb(dbPath);
    const { n } = reopened.$client.prepare(`select count(*) as n from ${table}`).get() as { n: number };
    reopened.close();
    return n;
  };
  return { db, services, rateDownload, priceDownload, count };
}

describe('stopServices: a switch of the database during a sync', () => {
  it('ends the rates sync of the services of the closed database without an error and without a write', async () => {
    const { db, services, rateDownload, priceDownload, count } = setup();
    const errors = vi.spyOn(log, 'error');
    const started = startServices(services);
    await rateDownload.asked;

    stopServices(services);
    db.close();
    rateDownload.answer([{ date: '2026-03-02', from: 'EUR', to: 'USD', rate: 1.08 }]);
    // The buy started a sync of its prices too, which the start waits for.
    priceDownload.answer({ currency: 'USD', closes: [{ date: '2026-03-02', close: 116.3 }] });
    await started;

    expect(errors).not.toHaveBeenCalled();
    expect(count('rates')).toBe(0);
  });

  it('ends the stock prices sync of the services of the closed database without an error and without a write', async () => {
    const { db, services, priceDownload, count } = setup();
    const errors = vi.spyOn(log, 'error');
    const sync = services.stockPrices.sync();
    await priceDownload.asked;

    stopServices(services);
    db.close();
    priceDownload.answer({ currency: 'USD', closes: [{ date: '2026-03-02', close: 116.3 }] });
    await sync;

    expect(errors).not.toHaveBeenCalled();
    expect(count('stock_prices')).toBe(0);
  });
});
