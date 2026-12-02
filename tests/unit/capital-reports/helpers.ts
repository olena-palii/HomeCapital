import { CASH_INSTITUTION_ID, createServices } from '@services';
import { memoryDb } from '@db';
import { unwrap } from '../helpers';
import { FakeRatesClient, NOW } from '../rates/helpers';

export { unwrap };

/** The whole calendar year 2025 in EUR: the period most capital report tests ask for. */
export const YEAR = { currency: 'EUR', from: '2025-01-01', to: '2025-12-31' };

/**
 * Every service on one in-memory DB without online rates or prices; today is 2026-03-15 unless told otherwise. It has the bank Monobank
 * with the account Black, the broker IBKR with its money account Main, the account Wallet of Cash, the exchange
 * Binance with its money account Euro and its crypto account Spot and the crypto currency BTC, the income category Salary, and the expense
 * category Food. Every record is in EUR on 2025-06-10 unless told otherwise; the stock VT trades in EUR.
 */
export function capitalSetup(now: () => Date = () => NOW) {
  const services = createServices(memoryDb(), new FakeRatesClient(() => undefined), now);
  const bank = unwrap(services.institutions.create({ name: 'Monobank', kind: 'bank' }));
  const ibkr = unwrap(services.institutions.create({ name: 'Interactive Brokers', code: 'IBKR', kind: 'broker' }));
  const binance = unwrap(services.institutions.create({ name: 'Binance', kind: 'exchange' }));
  const black = unwrap(services.accounts.create({ institution_id: bank.id, name: 'Black' }));
  const main = unwrap(services.accounts.create({ institution_id: ibkr.id, name: 'Main' }));
  const wallet = unwrap(services.accounts.create({ institution_id: CASH_INSTITUTION_ID, name: 'Wallet' }));
  const euro = unwrap(services.accounts.create({ institution_id: binance.id, name: 'Euro' }));
  const spot = unwrap(services.accounts.create({ institution_id: binance.id, name: 'Spot', type: 'crypto' }));
  unwrap(services.cryptoCurrencies.create({ code: 'BTC', name: 'Bitcoin' }));
  const salary = unwrap(services.incomeCategories.create({ name: 'Salary' }));
  const food = unwrap(services.categories.create({ name: 'Food' }));
  const values = { date: '2025-06-10', original_currency: 'EUR' };
  /** A balance of an account. */
  const balance = (accountId: number, date: string, original_amount: number, input: Record<string, unknown> = {}) =>
    unwrap(services.balances.create({ ...values, date, original_amount, account_id: accountId, ...input }));
  /** A trade of VT at IBKR. */
  const trade = (operation: 'buy' | 'sell', quantity: number, price: number, input: Record<string, unknown> = {}) => {
    const created = unwrap(
      services.investments.create({ ...values, broker_id: ibkr.id, stock: 'VT', operation, quantity, price, ...input }),
    );
    const vt = services.stocks.findByTicker('VT');
    if (vt && !vt.currency) unwrap(services.stocks.update(vt.id, { currency: 'EUR' }));
    return created;
  };
  const buy = (quantity: number, price: number, input: Record<string, unknown> = {}) =>
    trade('buy', quantity, price, input);
  const sell = (quantity: number, price: number, input: Record<string, unknown> = {}) =>
    trade('sell', quantity, price, input);
  /** Stores a close of a stock, by its ticker. */
  const close = (stock: string, date: string, value: number) =>
    unwrap(services.stockPrices.create({ stock, date, close: value }));
  /** Sets the values of a stock, by its ticker. */
  const stock = (ticker: string, input: Record<string, unknown>) => {
    const found = services.stocks.findByTicker(ticker);
    if (!found) throw new Error(`No stock ${ticker}`);
    return unwrap(services.stocks.update(found.id, input));
  };
  /** Stores a rate. */
  const rate = (date: string, from: string, to: string, value: number) =>
    unwrap(services.rates.create({ date, from_currency: from, to_currency: to, rate: value }));
  /** Sets the tax rate of Salary for each given year. */
  const taxRates = (rates: Record<number, number>) =>
    unwrap(
      services.incomeCategories.setTaxes(
        salary.id,
        Object.entries(rates).map(([year, tax_rate]) => ({ year: Number(year), tax_rate })),
      ),
    );
  /** An income of Salary. */
  const income = (original_amount: number, input: Record<string, unknown> = {}) =>
    unwrap(services.incomes.create({ ...values, original_amount, category_id: salary.id, ...input }));
  /** A tax paid, not withheld. */
  const tax = (original_amount: number, input: Record<string, unknown> = {}) =>
    unwrap(services.taxes.create({ ...values, original_amount, ...input }));
  /** An expense of Food, not mandatory. */
  const expense = (original_amount: number, input: Record<string, unknown> = {}) =>
    unwrap(
      services.expenses.create({
        ...values,
        original_amount,
        category_id: food.id,
        mandatory: false,
        regular: false,
        ...input,
      }),
    );
  /** Buys BTC with EUR of the Binance account Euro into Spot. */
  const buyCrypto = (sent: number, received: number, date = '2025-06-10') =>
    unwrap(
      services.transfers.create({
        type: 'crypto',
        from_account_id: euro.id,
        sent_date: date,
        sent_amount: sent,
        sent_currency: 'EUR',
        to_account_id: spot.id,
        received_date: date,
        received_amount: received,
        received_currency: 'BTC',
      }),
    );
  return {
    services,
    reports: services.capitalReports,
    bank,
    ibkr,
    binance,
    black,
    main,
    euro,
    wallet,
    balance,
    buy,
    sell,
    close,
    stock,
    rate,
    taxRates,
    income,
    tax,
    expense,
    buyCrypto,
  };
}
