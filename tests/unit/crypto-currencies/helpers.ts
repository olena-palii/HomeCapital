import { unwrap } from '../helpers';
import { newServices } from '../institutions/helpers';

export { newServices };

export function cryptoSetup() {
  const services = newServices();
  const [btc, usdt] = [
    ['BTC', 'Bitcoin'],
    ['USDT', 'Tether'],
  ].map(([code, name]) => unwrap(services.cryptoCurrencies.create({ code, name })));
  const binance = unwrap(services.institutions.create({ name: 'Binance', kind: 'exchange' }));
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
  const quantities = (year?: number) =>
    Object.fromEntries(services.cryptoCurrencies.list({ year }).items.map((crypto) => [crypto.code, crypto.quantity]));
  return { services, btc, usdt, binance, trade, quantities };
}
