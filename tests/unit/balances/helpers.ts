import { createServices } from '@services';
import type { BalanceService, RateService } from '@services';
import { memoryDb } from '@db';
import { unwrap } from '../helpers';
import { FakeRatesClient, NOW } from '../rates/helpers';

export { NOW };

export type BalanceServices = { balances: BalanceService; rates: RateService };

/** Balance service plus the services it depends on, all on one in-memory DB; the fake client returns no rates. */
export function newBalanceServices(): BalanceServices {
  return createServices(memoryDb(), new FakeRatesClient(() => undefined), () => NOW);
}

/** Creates a balance: by default Bank A, 10 EUR on 2026-03-10. */
export function addBalance(services: BalanceServices, input: Record<string, unknown> = {}) {
  return unwrap(
    services.balances.create({
      date: '2026-03-10',
      name: 'Bank A',
      original_amount: 10,
      original_currency: 'EUR',
      ...input,
    }),
  );
}

/** Stores a rate. */
export function addRate(services: BalanceServices, date: string, from: string, to: string, rate: number) {
  unwrap(services.rates.create({ date, from_currency: from, to_currency: to, rate }));
}
