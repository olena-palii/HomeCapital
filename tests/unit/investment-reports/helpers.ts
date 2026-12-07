import { createServices } from '@services';
import { memoryDb } from '@db';
import { unwrap } from '../helpers';
import { FakeRatesClient, NOW } from '../rates/helpers';

export { unwrap };

/** The whole calendar year 2025 in EUR: the period most investment report tests ask for. */
export const YEAR = { currency: 'EUR', from: '2025-01-01', to: '2025-12-31' };

/**
 * Every service on one in-memory DB without online rates or prices, with the brokers IBKR and Freedom, an account at
 * each, and the bank Monobank with an account; today is 2026-03-15.
 */
export function investmentSetup() {
  const services = createServices(memoryDb(), new FakeRatesClient(() => undefined), () => NOW);
  const ibkr = unwrap(services.institutions.create({ name: 'Interactive Brokers', code: 'IBKR', kind: 'broker' }));
  const freedom = unwrap(services.institutions.create({ name: 'Freedom Finance', code: 'FF', kind: 'broker' }));
  const bank = unwrap(services.institutions.create({ name: 'Monobank', kind: 'bank' }));
  const ibkrAccount = unwrap(services.accounts.create({ institution_id: ibkr.id, name: 'Main' }));
  const freedomAccount = unwrap(services.accounts.create({ institution_id: freedom.id, name: 'Main' }));
  const black = unwrap(services.accounts.create({ institution_id: bank.id, name: 'Black' }));
  /** A trade of VT at IBKR in EUR on 2025-06-10, with the given values on top. */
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
  /** A dividend of VT at IBKR in EUR on 2025-06-10, with the given values on top. */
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
  /** A commission of investing in EUR on 2025-06-10, with the given values on top. */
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
  /** A tax withheld in EUR on 2025-06-10, with the given values on top. */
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
  /** Stores a close of a stock, by its ticker. */
  const close = (stock: string, date: string, value: number) =>
    unwrap(services.stockPrices.create({ stock, date, close: value }));
  /** Sets the trading currency and optionally the asset class of a stock, by its ticker. */
  const stock = (ticker: string, values: Record<string, unknown>) => {
    const found = services.stocks.findByTicker(ticker);
    if (!found) throw new Error(`No stock ${ticker}`);
    return unwrap(services.stocks.update(found.id, values));
  };
  /** Stores a rate. */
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
    stock,
    rate,
  };
}
