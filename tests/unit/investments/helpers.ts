import { createServices } from '@services';
import { memoryDb } from '@db';
import { FakeRatesClient, NOW } from '../rates/helpers';
import { unwrap } from '../helpers';

export { NOW };

export function newInvestmentServices(now: () => Date = () => NOW) {
  const services = createServices(memoryDb(), new FakeRatesClient(() => undefined), now);
  unwrap(services.institutions.create({ name: 'Interactive Brokers', code: 'IBKR', kind: 'broker' }));
  return services;
}

export type InvestmentServices = ReturnType<typeof newInvestmentServices>;

export function ibkrId(services: InvestmentServices): number {
  return services.institutions.choices(['broker']).find((i) => i.code === 'IBKR')!.id;
}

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

export function addUsdRate(services: InvestmentServices): void {
  unwrap(services.rates.create({ date: '2026-03-10', from_currency: 'USD', to_currency: 'EUR', rate: 0.5 }));
}
