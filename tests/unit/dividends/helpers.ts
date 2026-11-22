import { createServices } from '@services';
import { memoryDb } from '@db';
import { FakeRatesClient, NOW } from '../rates/helpers';
import { unwrap } from '../helpers';

export { NOW };

/** Every service on one in-memory DB; the fake rates client returns no rates unless told otherwise. */
export function newDividendServices(now: () => Date = () => NOW) {
  return createServices(memoryDb(), new FakeRatesClient(() => undefined), now);
}

export type DividendServices = ReturnType<typeof newDividendServices>;

/** Creates a dividend on 2026-03-10 of 10 EUR from IBKR for AAPL, with the given fields replaced. */
export function addDividend(services: DividendServices, input: Record<string, unknown> = {}) {
  return unwrap(
    services.dividends.create({
      date: '2026-03-10',
      broker: 'IBKR',
      stock: 'AAPL',
      original_amount: 10,
      original_currency: 'EUR',
      ...input,
    }),
  );
}
