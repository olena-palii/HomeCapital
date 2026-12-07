import { createServices } from '@services';
import { memoryDb } from '@db';
import { unwrap } from '../helpers';
import { FakeRatesClient, NOW } from '../rates/helpers';

export { unwrap };

/** The whole calendar year 2025 in EUR: the period most cash flow report tests ask for. */
export const YEAR = { currency: 'EUR', from: '2025-01-01', to: '2025-12-31' };

/**
 * Every service on one in-memory DB without online rates, with the bank Monobank and its accounts Black and White,
 * the broker IBKR, the income category Salary, and the expense category Food; today is 2026-03-15.
 * Every record is in EUR on 2025-06-10 unless told otherwise.
 */
export function newCashFlowServices() {
  const services = createServices(memoryDb(), new FakeRatesClient(() => undefined), () => NOW);
  const bank = unwrap(services.institutions.create({ name: 'Monobank', kind: 'bank' }));
  const broker = unwrap(services.institutions.create({ name: 'Interactive Brokers', code: 'IBKR', kind: 'broker' }));
  const black = unwrap(services.accounts.create({ institution_id: bank.id, name: 'Black' }));
  const white = unwrap(services.accounts.create({ institution_id: bank.id, name: 'White' }));
  const salary = unwrap(services.incomeCategories.create({ name: 'Salary' }));
  const food = unwrap(services.categories.create({ name: 'Food' }));
  const values = { date: '2025-06-10', original_currency: 'EUR' };
  const income = (original_amount: number, input: Record<string, unknown> = {}) =>
    unwrap(services.incomes.create({ ...values, original_amount, category_id: salary.id, ...input }));
  const dividend = (original_amount: number, input: Record<string, unknown> = {}) =>
    unwrap(services.dividends.create({ ...values, original_amount, broker_id: broker.id, stock: 'VT', ...input }));
  const tax = (original_amount: number, input: Record<string, unknown> = {}) =>
    unwrap(services.taxes.create({ ...values, original_amount, ...input }));
  const commission = (original_amount: number, input: Record<string, unknown> = {}) =>
    unwrap(services.commissions.create({ ...values, original_amount, ...input }));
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
  /** A transfer of 100 EUR from Black to White that received `received`. */
  const transfer = (received: number, input: Record<string, unknown> = {}) =>
    unwrap(
      services.transfers.create({
        from_account_id: black.id,
        sent_date: values.date,
        sent_amount: 100,
        sent_currency: 'EUR',
        to_account_id: white.id,
        received_date: values.date,
        received_amount: received,
        received_currency: 'EUR',
        ...input,
      }),
    );
  /** A trade of VT at IBKR of one share at `amount`. */
  const trade = (operation: 'buy' | 'sell', amount: number, input: Record<string, unknown> = {}) =>
    unwrap(
      services.investments.create({
        ...values,
        broker_id: broker.id,
        stock: 'VT',
        operation,
        quantity: 1,
        original_amount: amount,
        ...input,
      }),
    );
  const buy = (amount: number, input: Record<string, unknown> = {}) => trade('buy', amount, input);
  const sell = (amount: number, input: Record<string, unknown> = {}) => trade('sell', amount, input);
  return {
    services,
    reports: services.cashFlowReports,
    black,
    income,
    dividend,
    tax,
    commission,
    expense,
    transfer,
    buy,
    sell,
  };
}
