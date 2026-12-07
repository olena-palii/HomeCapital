import { createServices } from '@services';
import { isOnline } from '@services/clients/network';
import { ClientError } from '@services/clients/errors';
import { StockNotFound } from '@services/clients/stocks/client';
import type { FetchedClose, StockPricesClient } from '@services/clients/stocks/client';
import { memoryDb } from '@db';
import { FakeRatesClient, NOW, days } from '../rates/helpers';
import { unwrap } from '../helpers';

export { NOW, days };

export type PriceCall = { ticker: string; from: string; to: string };

/**
 * In-memory prices source. `closeFor` decides which closes exist (undefined: no close that day, a weekend);
 * `currencyFor` is the trading currency the source reports; a ticker in `unknown` is not known to the source;
 * `failFor` makes matching requests throw. Like the real `httpRequest`, it rejects as offline without recording a call
 * while the OS reports no network.
 */
export class FakePricesClient implements StockPricesClient {
  calls: PriceCall[] = [];
  unknown = new Set<string>();
  failFor: (ticker: string) => ClientError | undefined = () => undefined;
  currencyFor: (ticker: string) => string = () => 'USD';
  /** Runs before a request is answered, for tests that write while a sync runs. */
  beforeAnswer: (ticker: string) => void = () => undefined;

  constructor(public closeFor: (ticker: string, date: string) => number | undefined = () => 100) {}

  async fetchCloses(ticker: string, from: string, to: string): Promise<{ currency: string; closes: FetchedClose[] }> {
    if (!isOnline()) throw new ClientError('offline', 'No network connection');
    this.calls.push({ ticker, from, to });
    await Promise.resolve();
    this.beforeAnswer(ticker);
    if (this.unknown.has(ticker)) throw new StockNotFound(ticker);
    const error = this.failFor(ticker);
    if (error) throw error;
    const closes: FetchedClose[] = [];
    for (const date of days(from, to)) {
      const close = this.closeFor(ticker, date);
      if (close !== undefined) closes.push({ date, close });
    }
    return { currency: this.currencyFor(ticker), closes };
  }
}

/**
 * Every service on one in-memory DB, with the broker IBKR "Interactive Brokers" and the given prices source; today is
 * 2026-03-15 unless told otherwise.
 */
export function newPriceServices(client: StockPricesClient = new FakePricesClient(), now: () => Date = () => NOW) {
  const services = createServices(memoryDb(), new FakeRatesClient(() => undefined), now, undefined, undefined, client);
  unwrap(services.institutions.create({ name: 'Interactive Brokers', code: 'IBKR', kind: 'broker' }));
  return services;
}

export type PriceServices = ReturnType<typeof newPriceServices>;

/** Creates the price 116.3 of VT on 2026-03-10, with the given fields replaced. */
export function addPrice(services: PriceServices, input: Record<string, unknown> = {}) {
  return unwrap(services.stockPrices.create({ date: '2026-03-10', stock: 'VT', close: 116.3, ...input }));
}

/** Creates a buy at IBKR of 1 share of a stock at 100 USD on a date. */
export function addBuy(services: PriceServices, stock: string, date: string) {
  const broker_id = services.institutions.choices(['broker']).find((i) => i.code === 'IBKR')!.id;
  return unwrap(
    services.investments.create({
      date,
      broker_id,
      stock,
      operation: 'buy',
      quantity: 1,
      original_amount: 100,
      original_currency: 'USD',
    }),
  );
}
