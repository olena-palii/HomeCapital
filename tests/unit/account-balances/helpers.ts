import { CASH_INSTITUTION_ID, createServices } from '@services';
import { memoryDb } from '@db';
import { unwrap } from '../helpers';
import { FakeRatesClient, NOW } from '../rates/helpers';

export { unwrap };

/**
 * Every service on one in-memory DB without online rates, with the bank Monobank and its multi-currency account
 * Black, and the multi-currency account Wallet of Cash; today is 2026-03-15.
 */
export function balanceSetup() {
  const services = createServices(memoryDb(), new FakeRatesClient(() => undefined), () => NOW);
  const bank = unwrap(services.institutions.create({ name: 'Monobank', kind: 'bank' }));
  const black = unwrap(services.accounts.create({ institution_id: bank.id, name: 'Black' }));
  const wallet = unwrap(services.accounts.create({ institution_id: CASH_INSTITUTION_ID, name: 'Wallet' }));
  /** A balance of an account in EUR, with the given values on top. */
  const balance = (accountId: number, date: string, original_amount: number, input: Record<string, unknown> = {}) =>
    unwrap(
      services.balances.create({ date, original_amount, original_currency: 'EUR', account_id: accountId, ...input }),
    );
  /** Stores a rate. */
  const rate = (date: string, from: string, to: string, value: number) =>
    unwrap(services.rates.create({ date, from_currency: from, to_currency: to, rate: value }));
  return { services, balances: services.accountBalances, bank, black, wallet, balance, rate };
}
