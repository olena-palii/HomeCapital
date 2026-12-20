import { createServices } from '@services';
import { memoryDb } from '@db';
import { unwrap } from '../helpers';
import { FakeRatesClient, NOW } from '../rates/helpers';

export { unwrap };

export const YEAR = { currency: 'EUR', from: '2025-01-01', to: '2025-12-31' };

export function newTaxFeeReportServices(now: () => Date = () => NOW) {
  const services = createServices(memoryDb(), new FakeRatesClient(() => undefined), now);
  const bank = unwrap(services.institutions.create({ name: 'Monobank', kind: 'bank' }));
  const broker = unwrap(services.institutions.create({ name: 'Interactive Brokers', code: 'IBKR', kind: 'broker' }));
  const black = unwrap(services.accounts.create({ institution_id: bank.id, name: 'Black' }));
  const white = unwrap(services.accounts.create({ institution_id: bank.id, name: 'White' }));
  const brokerAccount = unwrap(services.accounts.create({ institution_id: broker.id, name: 'Main' }));
  const tax = (original_amount: number, input: Record<string, unknown> = {}) =>
    unwrap(services.taxes.create({ date: '2025-06-10', original_amount, original_currency: 'EUR', ...input }));
  const commission = (original_amount: number, input: Record<string, unknown> = {}) =>
    unwrap(services.commissions.create({ date: '2025-06-10', original_amount, original_currency: 'EUR', ...input }));
  const transfer = (received: number, input: Record<string, unknown> = {}) =>
    unwrap(
      services.transfers.create({
        from_account_id: black.id,
        sent_date: '2025-06-10',
        sent_amount: 100,
        sent_currency: 'EUR',
        to_account_id: white.id,
        received_date: '2025-06-10',
        received_amount: received,
        received_currency: 'EUR',
        ...input,
      }),
    );
  const category = (name: string, rates: Record<number, number> = {}) => {
    const created = unwrap(services.incomeCategories.create({ name }));
    const taxes = Object.entries(rates).map(([year, tax_rate]) => ({ year: Number(year), tax_rate }));
    if (taxes.length > 0) unwrap(services.incomeCategories.setTaxes(created.id, taxes));
    return created;
  };
  const income = (category_id: number, original_amount: number, input: Record<string, unknown> = {}) =>
    unwrap(
      services.incomes.create({ date: '2025-06-10', original_amount, original_currency: 'EUR', category_id, ...input }),
    );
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
  const rate = (date: string, from: string, to: string, value: number) =>
    unwrap(services.rates.create({ date, from_currency: from, to_currency: to, rate: value }));
  return {
    services,
    reports: services.taxFeeReports,
    bank,
    broker,
    black,
    white,
    brokerAccount,
    tax,
    commission,
    transfer,
    category,
    income,
    dividend,
    rate,
  };
}
