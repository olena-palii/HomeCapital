import { createServices } from '@services';
import { memoryDb } from '@db';
import { unwrap } from '../helpers';
import { FakeRatesClient, NOW } from '../rates/helpers';

export { NOW };

/** Every service on one in-memory DB; the fake client returns no rates. */
export function newBalanceServices() {
  return createServices(memoryDb(), new FakeRatesClient(() => undefined), () => NOW);
}

export type BalanceServices = ReturnType<typeof newBalanceServices>;

/** Creates a bank of this name. */
export function addBank(services: BalanceServices, name: string) {
  return unwrap(services.institutions.create({ name, kind: 'bank' }));
}

/** Creates a balance: by default in Cash, 10 EUR on 2026-03-10. */
export function addBalance(services: BalanceServices, input: Record<string, unknown> = {}) {
  return unwrap(
    services.balances.create({
      date: '2026-03-10',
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
