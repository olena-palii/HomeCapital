import { unwrap } from '../helpers';
import { addTransfer, received, sent, setup } from '../transfers/helpers';

export { addTransfer, received, sent };

/**
 * Services with the accounts of the transfer tests, the broker IBKR, the crypto exchange Binance, and the income
 * category Salary, and what adds
 * a record of each table a fee goes with and a fee of each kind.
 */
export function feesSetup() {
  const base = setup();
  const { services } = base;
  const broker = unwrap(services.institutions.create({ name: 'Interactive Brokers', code: 'IBKR', kind: 'broker' }));
  const binance = unwrap(services.institutions.create({ name: 'Binance', kind: 'exchange' }));
  const salary = unwrap(services.incomeCategories.create({ name: 'Salary' }));
  const values = { date: '2026-03-10', original_amount: 100, original_currency: 'EUR' };
  const income = (input: Record<string, unknown> = {}) =>
    unwrap(services.incomes.create({ ...values, category_id: salary.id, ...input }));
  const dividend = (input: Record<string, unknown> = {}) =>
    unwrap(services.dividends.create({ ...values, broker_id: broker.id, stock: 'AAPL', ...input }));
  const investment = (input: Record<string, unknown> = {}) =>
    unwrap(
      services.investments.create({
        date: '2026-03-10',
        broker_id: broker.id,
        stock: 'VT',
        operation: 'buy',
        quantity: 10,
        original_amount: 100,
        original_currency: 'EUR',
        ...input,
      }),
    );
  /** A buy of 100 USDT at 1 EUR at Binance on 2026-03-10, with the given values on top. */
  const cryptoInvestment = (input: Record<string, unknown> = {}) =>
    unwrap(
      services.cryptoInvestments.create({
        date: '2026-03-10',
        exchange_id: binance.id,
        asset: 'USDT',
        operation: 'buy',
        quantity: 100,
        original_amount: 100,
        original_currency: 'EUR',
        ...input,
      }),
    );
  /** A transfer of 100 EUR from Black to White on 2026-03-10, with the given values on top. */
  const transfer = (input: Record<string, unknown> = {}) =>
    addTransfer(services, { ...sent(base.black.id), ...received(base.white.id), ...input });
  /** A commission of 1 EUR on 2026-03-10, with the given values on top. */
  const commission = (input: Record<string, unknown> = {}) =>
    unwrap(services.commissions.create({ ...values, original_amount: 1, ...input }));
  /** A withholding tax of 1 EUR on 2026-03-10, with the given values on top. */
  const tax = (input: Record<string, unknown> = {}) =>
    unwrap(services.taxes.create({ ...values, original_amount: 1, withheld: true, ...input }));
  /** The fees of a record as `[kind, id]`, in the order `of` gives them. */
  const feesOf = (table: 'incomes' | 'transfers' | 'investments' | 'crypto_investments' | 'dividends', id: number) =>
    unwrap(services.fees.of(table, id)).items.map((item) => [item.kind, item.id]);
  return {
    ...base,
    broker,
    binance,
    income,
    dividend,
    investment,
    cryptoInvestment,
    transfer,
    commission,
    tax,
    feesOf,
  };
}
