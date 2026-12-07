import { unwrap } from '../helpers';
import { newServices } from '../institutions/helpers';

export { newServices };

/** Services with the crypto currencies BTC and USDT and the crypto exchange Binance. */
export function cryptoSetup() {
  const services = newServices();
  const [btc, usdt] = [
    ['BTC', 'Bitcoin'],
    ['USDT', 'Tether'],
  ].map(([code, name]) => unwrap(services.cryptoCurrencies.create({ code, name })));
  const binance = unwrap(services.institutions.create({ name: 'Binance', kind: 'exchange' }));
  /** Adds a crypto investment at Binance at a price of 1 EUR, on 2026-03-10 by default. */
  const trade = (asset: string, operation: 'buy' | 'sell', quantity: number, date = '2026-03-10') =>
    unwrap(
      services.cryptoInvestments.create({
        date,
        exchange_id: binance.id,
        asset,
        operation,
        quantity,
        original_amount: Math.round(quantity * 100) / 100,
        original_currency: 'EUR',
      }),
    );
  /** The quantity of each crypto currency, by its code: at the end of a year, or of every year. */
  const quantities = (year?: number) =>
    Object.fromEntries(services.cryptoCurrencies.list({ year }).items.map((crypto) => [crypto.code, crypto.quantity]));
  return { services, btc, usdt, binance, trade, quantities };
}
