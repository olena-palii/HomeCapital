import { createServices } from '@services';
import { memoryDb } from '@db';
import { FakeRatesClient, NOW } from '../rates/helpers';
import { unwrap } from '../helpers';

export { NOW };

export function newCryptoServices(now: () => Date = () => NOW) {
  const services = createServices(memoryDb(), new FakeRatesClient(() => undefined), now);
  unwrap(services.institutions.create({ name: 'Binance', kind: 'exchange' }));
  unwrap(services.cryptoCurrencies.create({ code: 'USDT', name: 'Tether' }));
  return services;
}

export type CryptoServices = ReturnType<typeof newCryptoServices>;

export function binanceId(services: CryptoServices): number {
  return services.institutions.choices(['exchange']).find((i) => i.name === 'Binance')!.id;
}

export function addCryptoInvestment(services: CryptoServices, input: Record<string, unknown> = {}) {
  return unwrap(
    services.cryptoInvestments.create({
      date: '2026-03-10',
      exchange_id: binanceId(services),
      asset: 'USDT',
      operation: 'buy',
      quantity: 1000,
      original_amount: 920,
      original_currency: 'EUR',
      ...input,
    }),
  );
}

export function addEurRate(services: CryptoServices): void {
  unwrap(services.rates.create({ date: '2026-03-10', from_currency: 'EUR', to_currency: 'USD', rate: 2 }));
}
