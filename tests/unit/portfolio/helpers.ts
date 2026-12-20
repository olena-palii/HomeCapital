import { createServices } from '@services';
import { memoryDb } from '@db';
import { unwrap } from '../helpers';
import { FakeRatesClient, NOW } from '../rates/helpers';

export { unwrap };

export function portfolioSetup() {
  const services = createServices(memoryDb(), new FakeRatesClient(() => undefined), () => NOW);
  const ibkr = unwrap(services.institutions.create({ name: 'Interactive Brokers', code: 'IBKR', kind: 'broker' }));
  const freedom = unwrap(services.institutions.create({ name: 'Freedom Finance', code: 'FF', kind: 'broker' }));
  const trade = (operation: 'buy' | 'sell', quantity: number, price: number, input: Record<string, unknown> = {}) =>
    unwrap(
      services.investments.create({
        date: '2026-03-02',
        broker_id: ibkr.id,
        stock: 'VT',
        operation,
        quantity,
        original_amount: Math.round(quantity * price * 100) / 100,
        original_currency: 'EUR',
        ...input,
      }),
    );
  const buy = (quantity: number, price: number, input: Record<string, unknown> = {}) =>
    trade('buy', quantity, price, input);
  const sell = (quantity: number, price: number, input: Record<string, unknown> = {}) =>
    trade('sell', quantity, price, input);
  const close = (stock: string, date: string, value: number) =>
    unwrap(services.stockPrices.create({ stock, date, close: value }));
  const tradedIn = (stock: string, currency: string) => {
    const found = services.stocks.findByTicker(stock);
    if (!found) throw new Error(`No stock ${stock}`);
    unwrap(services.stocks.update(found.id, { currency }));
    return found;
  };
  const rate = (date: string, from: string, to: string, value: number) =>
    unwrap(services.rates.create({ date, from_currency: from, to_currency: to, rate: value }));
  return { services, ibkr, freedom, trade, buy, sell, close, tradedIn, rate };
}
