import { createServices } from '@services';
import { memoryDb } from '@db';
import { FakeRatesClient, NOW } from '../rates/helpers';
import { unwrap } from '../helpers';

export { NOW };

export function newDividendServices(now: () => Date = () => NOW) {
  const services = createServices(memoryDb(), new FakeRatesClient(() => undefined), now);
  unwrap(services.institutions.create({ name: 'Interactive Brokers', code: 'IBKR', kind: 'broker' }));
  return services;
}

export type DividendServices = ReturnType<typeof newDividendServices>;

export function institutionId(services: DividendServices, name = 'Interactive Brokers'): number {
  return services.institutions.choices().find((i) => i.name === name)!.id;
}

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
