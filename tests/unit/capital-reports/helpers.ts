import { CASH_INSTITUTION_ID, createServices } from '@services';
import { memoryDb } from '@db';
import { accountHolder } from '../account-balances/statements';
import { unwrap } from '../helpers';
import { FakeRatesClient, NOW } from '../rates/helpers';

export { unwrap };

export const YEAR = { currency: 'EUR', from: '2025-01-01', to: '2025-12-31' };

export function capitalSetup(now: () => Date = () => NOW) {
  const services = createServices(memoryDb(), new FakeRatesClient(() => undefined), now);
  const bank = unwrap(services.institutions.create({ name: 'Monobank', kind: 'bank' }));
  const ibkr = unwrap(services.institutions.create({ name: 'Interactive Brokers', code: 'IBKR', kind: 'broker' }));
  const binance = unwrap(services.institutions.create({ name: 'Binance', kind: 'exchange' }));
  const black = unwrap(services.accounts.create({ institution_id: bank.id, name: 'Black' }));
  const main = unwrap(services.accounts.create({ institution_id: ibkr.id, name: 'Main' }));
  const wallet = unwrap(services.accounts.create({ institution_id: CASH_INSTITUTION_ID, name: 'Wallet' }));
  const euro = unwrap(services.accounts.create({ institution_id: binance.id, name: 'Euro' }));
  const salary = unwrap(services.incomeCategories.create({ name: 'Salary' }));
  const food = unwrap(services.categories.create({ name: 'Food' }));
  const values = { date: '2025-06-10', original_currency: 'EUR' };
  const hold = accountHolder(services);
  const holdsFromDateOn = (
    accountId: number,
    date: string,
    amount: number,
    input: { original_currency?: string } = {},
  ) => hold(accountId, date, amount, input.original_currency ?? values.original_currency);
  const trade = (operation: 'buy' | 'sell', quantity: number, price: number, input: Record<string, unknown> = {}) => {
    const created = unwrap(
      services.investments.create({
        ...values,
        broker_id: ibkr.id,
        stock: 'VT',
        operation,
        quantity,
        original_amount: Math.round(quantity * price * 100) / 100,
        ...input,
      }),
    );
    const vt = services.stocks.findByTicker('VT');
    if (vt && !vt.currency) unwrap(services.stocks.update(vt.id, { currency: 'EUR' }));
    return created;
  };
  const buy = (quantity: number, price: number, input: Record<string, unknown> = {}) =>
    trade('buy', quantity, price, input);
  const sell = (quantity: number, price: number, input: Record<string, unknown> = {}) =>
    trade('sell', quantity, price, input);
  const close = (stock: string, date: string, value: number) =>
    unwrap(services.stockPrices.create({ stock, date, close: value }));
  const setStockValues = (ticker: string, input: Record<string, unknown>) => {
    const found = services.stocks.findByTicker(ticker);
    if (!found) throw new Error(`No stock ${ticker}`);
    return unwrap(services.stocks.update(found.id, input));
  };
  const rate = (date: string, from: string, to: string, value: number) =>
    unwrap(services.rates.create({ date, from_currency: from, to_currency: to, rate: value }));
  const taxRates = (rates: Record<number, number>) =>
    unwrap(
      services.incomeCategories.setTaxes(
        salary.id,
        Object.entries(rates).map(([year, tax_rate]) => ({ year: Number(year), tax_rate })),
      ),
    );
  const income = (original_amount: number, input: Record<string, unknown> = {}) =>
    unwrap(services.incomes.create({ ...values, original_amount, category_id: salary.id, ...input }));
  const tax = (original_amount: number, input: Record<string, unknown> = {}) =>
    unwrap(services.taxes.create({ ...values, original_amount, ...input }));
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
  const buyBtcOutsideTheCapital = (proceeds: number, quantity: number, date = '2025-06-10') =>
    unwrap(
      services.cryptoInvestments.create({
        date,
        exchange_id: binance.id,
        asset: 'BTC',
        operation: 'buy',
        quantity,
        original_amount: proceeds,
        original_currency: 'EUR',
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
    balance: holdsFromDateOn,
    buy,
    sell,
    close,
    stock: setStockValues,
    rate,
    taxRates,
    income,
    tax,
    expense,
    buyCrypto: buyBtcOutsideTheCapital,
  };
}
