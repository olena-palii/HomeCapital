import { createServices } from '@services';
import { memoryDb } from '@db';
import { FakeRatesClient, NOW } from '../rates/helpers';
import { unwrap } from '../helpers';

export { NOW };

/**
 * Every service on one in-memory DB, with the crypto exchange Binance and the crypto currency USDT "Tether"; the fake
 * rates client returns no rates unless told otherwise.
 */
export function newCryptoServices(now: () => Date = () => NOW) {
  const services = createServices(memoryDb(), new FakeRatesClient(() => undefined), now);
  unwrap(services.institutions.create({ name: 'Binance', kind: 'exchange' }));
  unwrap(services.cryptoCurrencies.create({ code: 'USDT', name: 'Tether' }));
  return services;
}

export type CryptoServices = ReturnType<typeof newCryptoServices>;

/** Id of the exchange Binance. */
export function binanceId(services: CryptoServices): number {
  return services.institutions.choices(['exchange']).find((i) => i.name === 'Binance')!.id;
}

/** Creates a buy on 2026-03-10 at Binance of 1,000 USDT for 920 EUR (0.92 each), with the given fields replaced. */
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

/** A rate of 2 from EUR to USD on 2026-03-10. */
export function addEurRate(services: CryptoServices): void {
  unwrap(services.rates.create({ date: '2026-03-10', from_currency: 'EUR', to_currency: 'USD', rate: 2 }));
}
