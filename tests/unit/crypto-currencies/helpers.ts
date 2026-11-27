import { unwrap } from '../helpers';
import { newServices } from '../institutions/helpers';

export { newServices };

type Account = { id: number };
type Move = { from: Account; sent: [number, string]; to: Account; received: [number, string]; date?: string };

/**
 * Services with the crypto currencies BTC and USDT, the exchange Binance with its accounts Euro (money) and Spot
 * (crypto), and the crypto account Wallet of the exchange Ledger.
 */
export function cryptoSetup() {
  const services = newServices();
  const [btc, usdt] = [
    ['BTC', 'Bitcoin'],
    ['USDT', 'Tether'],
  ].map(([code, name]) => unwrap(services.cryptoCurrencies.create({ code, name })));
  const binance = unwrap(services.institutions.create({ name: 'Binance', kind: 'exchange' }));
  const ledger = unwrap(services.institutions.create({ name: 'Ledger', kind: 'exchange' }));
  const account = (input: Record<string, unknown>) => unwrap(services.accounts.create(input));
  const euro = account({ institution_id: binance.id, name: 'Euro' });
  const spot = account({ institution_id: binance.id, name: 'Spot', type: 'crypto' });
  const wallet = account({ institution_id: ledger.id, name: 'Wallet', type: 'crypto' });
  /** Adds a crypto transfer, on 2026-03-10 by default. */
  const transfer = ({ from, sent, to, received, date = '2026-03-10' }: Move) =>
    unwrap(
      services.transfers.create({
        type: 'crypto',
        from_account_id: from.id,
        sent_date: date,
        sent_amount: sent[0],
        sent_currency: sent[1],
        to_account_id: to.id,
        received_date: date,
        received_amount: received[0],
        received_currency: received[1],
      }),
    );
  /** The quantity of each crypto currency, by its code: at the end of a year, or of every year. */
  const quantities = (year?: number) =>
    Object.fromEntries(services.cryptoCurrencies.list({ year }).items.map((crypto) => [crypto.code, crypto.quantity]));
  return { services, btc, usdt, euro, spot, wallet, transfer, quantities };
}
