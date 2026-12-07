import { createServices } from '@services';
import { memoryDb } from '@db';
import { FakeRatesClient, NOW } from '../rates/helpers';
import { unwrap } from '../helpers';

export { NOW };

/**
 * Every service on one in-memory DB, with the broker IBKR "Interactive Brokers"; the fake rates client returns no rates
 * unless told otherwise.
 */
export function newInvestmentServices(now: () => Date = () => NOW) {
  const services = createServices(memoryDb(), new FakeRatesClient(() => undefined), now);
  unwrap(services.institutions.create({ name: 'Interactive Brokers', code: 'IBKR', kind: 'broker' }));
  return services;
}

export type InvestmentServices = ReturnType<typeof newInvestmentServices>;

/** Id of the broker IBKR. */
export function ibkrId(services: InvestmentServices): number {
  return services.institutions.choices(['broker']).find((i) => i.code === 'IBKR')!.id;
}

/** Creates a buy on 2026-03-10 at IBKR of 12 VT for 1711.44 USD (142.62 each), with the given fields replaced. */
export function addInvestment(services: InvestmentServices, input: Record<string, unknown> = {}) {
  return unwrap(
    services.investments.create({
      date: '2026-03-10',
      broker_id: ibkrId(services),
      stock: 'VT',
      operation: 'buy',
      quantity: 12,
      original_amount: 1711.44,
      original_currency: 'USD',
      ...input,
    }),
  );
}

/** A rate of 0.5 from USD to EUR on 2026-03-10. */
export function addUsdRate(services: InvestmentServices): void {
  unwrap(services.rates.create({ date: '2026-03-10', from_currency: 'USD', to_currency: 'EUR', rate: 0.5 }));
}
