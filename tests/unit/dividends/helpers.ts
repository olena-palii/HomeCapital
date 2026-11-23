import { createServices } from '@services';
import { memoryDb } from '@db';
import { FakeRatesClient, NOW } from '../rates/helpers';
import { unwrap } from '../helpers';

export { NOW };

/**
 * Every service on one in-memory DB, with the broker IBKR "Interactive Brokers"; the fake rates client returns no rates
 * unless told otherwise.
 */
export function newDividendServices(now: () => Date = () => NOW) {
  const services = createServices(memoryDb(), new FakeRatesClient(() => undefined), now);
  unwrap(services.institutions.create({ name: 'Interactive Brokers', code: 'IBKR', kind: 'broker' }));
  return services;
}

export type DividendServices = ReturnType<typeof newDividendServices>;

/** Id of the stored institution of this name. */
export function institutionId(services: DividendServices, name = 'Interactive Brokers'): number {
  return services.institutions.choices().find((i) => i.name === name)!.id;
}

/** Creates a dividend on 2026-03-10 of 10 EUR from IBKR for AAPL, with the given fields replaced. */
export function addDividend(services: DividendServices, input: Record<string, unknown> = {}) {
  return unwrap(
    services.dividends.create({
      date: '2026-03-10',
      broker_id: institutionId(services),
      stock: 'AAPL',
      original_amount: 10,
      original_currency: 'EUR',
      ...input,
    }),
  );
}
