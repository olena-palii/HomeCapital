import { createServices } from '@services';
import { memoryDb } from '@db';
import { unwrap } from '../helpers';
import { FakeRatesClient, NOW } from '../rates/helpers';

export { unwrap };

export const YEAR = { currency: 'EUR', from: '2025-01-01', to: '2025-12-31' };

export function investmentSetup() {
  const services = createServices(memoryDb(), new FakeRatesClient(() => undefined), () => NOW);
  const ibkr = unwrap(services.institutions.create({ name: 'Interactive Brokers', code: 'IBKR', kind: 'broker' }));
  const freedom = unwrap(services.institutions.create({ name: 'Freedom Finance', code: 'FF', kind: 'broker' }));
  const bank = unwrap(services.institutions.create({ name: 'Monobank', kind: 'bank' }));
  const ibkrAccount = unwrap(services.accounts.create({ institution_id: ibkr.id, name: 'Main' }));
  const freedomAccount = unwrap(services.accounts.create({ institution_id: freedom.id, name: 'Main' }));
  const black = unwrap(services.accounts.create({ institution_id: bank.id, name: 'Black' }));
  const trade = (operation: 'buy' | 'sell', quantity: number, price: number, input: Record<string, unknown> = {}) =>
    unwrap(
      services.investments.create({
        date: '2025-06-10',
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
  const dividend = (original_amount: number, input: Record<string, unknown> = {}) =>
    unwrap(
      services.dividends.create({
        date: '2025-06-10',
        original_amount,
        original_currency: 'EUR',
        broker_id: ibkr.id,
        stock: 'VT',
        ...input,
      }),
    );
  const commission = (original_amount: number, input: Record<string, unknown> = {}) =>
    unwrap(
      services.commissions.create({
        date: '2025-06-10',
        original_amount,
        original_currency: 'EUR',
        investment: true,
        ...input,
      }),
    );
  const tax = (original_amount: number, input: Record<string, unknown> = {}) =>
    unwrap(
      services.taxes.create({
        date: '2025-06-10',
        original_amount,
        original_currency: 'EUR',
        withheld: true,
        ...input,
      }),
    );
  const close = (stock: string, date: string, value: number) =>
    unwrap(services.stockPrices.create({ stock, date, close: value }));
  const setStockValues = (ticker: string, values: Record<string, unknown>) => {
    const found = services.stocks.findByTicker(ticker);
    if (!found) throw new Error(`No stock ${ticker}`);
    return unwrap(services.stocks.update(found.id, values));
  };
  const rate = (date: string, from: string, to: string, value: number) =>
    unwrap(services.rates.create({ date, from_currency: from, to_currency: to, rate: value }));
  return {
    services,
    reports: services.investmentReports,
    ibkr,
    freedom,
    bank,
    ibkrAccount,
    freedomAccount,
    black,
    buy,
    sell,
    dividend,
    commission,
    tax,
    close,
    stock: setStockValues,
    rate,
  };
}
