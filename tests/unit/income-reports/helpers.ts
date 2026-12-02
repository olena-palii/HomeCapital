import { createServices } from '@services';
import { memoryDb } from '@db';
import { unwrap } from '../helpers';
import { FakeRatesClient, NOW } from '../rates/helpers';

export { unwrap };

/** The whole calendar year 2025 in EUR: the period most income report tests ask for. */
export const YEAR = { currency: 'EUR', from: '2025-01-01', to: '2025-12-31' };

/** Every service on one in-memory DB without online rates; today is 2026-03-15 unless told otherwise. */
export function newIncomeReportServices(now: () => Date = () => NOW) {
  const services = createServices(memoryDb(), new FakeRatesClient(() => undefined), now);
  const broker = unwrap(services.institutions.create({ name: 'Interactive Brokers', code: 'IBKR', kind: 'broker' }));
  const bank = unwrap(services.institutions.create({ name: 'Monobank', kind: 'bank' }));
  const account = unwrap(services.accounts.create({ institution_id: bank.id, name: 'Black' }));
  /** An income category with the tax rate of each given year. */
  const category = (name: string, rates: Record<number, number> = {}) => {
    const created = unwrap(services.incomeCategories.create({ name }));
    const taxes = Object.entries(rates).map(([year, tax_rate]) => ({ year: Number(year), tax_rate }));
    if (taxes.length > 0) unwrap(services.incomeCategories.setTaxes(created.id, taxes));
    return created;
  };
  /** An income of the category in EUR, on 2025-06-10 unless told otherwise. */
  const income = (category_id: number, original_amount: number, input: Record<string, unknown> = {}) =>
    unwrap(
      services.incomes.create({
        date: '2025-06-10',
        original_amount,
        original_currency: 'EUR',
        category_id,
        ...input,
      }),
    );
  /** A dividend of AAPL at IBKR in EUR, on 2025-06-10 unless told otherwise. */
  const dividend = (original_amount: number, input: Record<string, unknown> = {}) =>
    unwrap(
      services.dividends.create({
        date: '2025-06-10',
        original_amount,
        original_currency: 'EUR',
        broker_id: broker.id,
        stock: 'AAPL',
        ...input,
      }),
    );
  /** A tax paid in EUR on 2025-06-10, not withheld, unless told otherwise. */
  const tax = (original_amount: number, input: Record<string, unknown> = {}) =>
    unwrap(services.taxes.create({ date: '2025-06-10', original_amount, original_currency: 'EUR', ...input }));
  /** A commission in EUR on 2025-06-10. */
  const commission = (original_amount: number, input: Record<string, unknown> = {}) =>
    unwrap(services.commissions.create({ date: '2025-06-10', original_amount, original_currency: 'EUR', ...input }));
  /** Stores a rate. */
  const rate = (date: string, from: string, to: string, value: number) =>
    unwrap(services.rates.create({ date, from_currency: from, to_currency: to, rate: value }));
  return {
    services,
    reports: services.incomeReports,
    broker,
    account,
    category,
    income,
    dividend,
    tax,
    commission,
    rate,
  };
}
