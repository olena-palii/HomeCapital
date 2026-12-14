import { CASH_INSTITUTION_ID, createServices } from '@services';
import { memoryDb } from '@db';
import { unwrap } from '../helpers';
import { FakeRatesClient, NOW } from '../rates/helpers';
import { importOperations, setStartBalance } from './statements';

export { unwrap };

/**
 * Every service on one in-memory DB without online rates, with the bank Monobank and its multi-currency account
 * Black, and the multi-currency account Wallet of Cash; today is 2026-03-15 unless told otherwise.
 */
export function balanceSetup(now: Date = NOW) {
  const services = createServices(memoryDb(), new FakeRatesClient(() => undefined), () => now);
  const bank = unwrap(services.institutions.create({ name: 'Monobank', kind: 'bank' }));
  const black = unwrap(services.accounts.create({ institution_id: bank.id, name: 'Black' }));
  const wallet = unwrap(services.accounts.create({ institution_id: CASH_INSTITUTION_ID, name: 'Wallet' }));
  /** A transaction of an account in EUR on a date of the bank, imported from a statement. */
  const transaction = (accountId: number, date: string, amount: number, currency = 'EUR') =>
    importOperations(services, accountId, [{ date, amount, currency }]);
  /** The start balance of one currency of an account, in place of the one it has. */
  const start = (accountId: number, date: string, amount: number, currency = 'EUR') =>
    setStartBalance(services, accountId, { date, amount, currency });
  /** A written balance of an account in EUR. */
  const written = (accountId: number, date: string, original_amount: number, original_currency = 'EUR') =>
    unwrap(services.balances.create({ date, original_amount, original_currency, account_id: accountId }));
  /** Stores a rate. */
  const rate = (date: string, from: string, to: string, value: number) =>
    unwrap(services.rates.create({ date, from_currency: from, to_currency: to, rate: value }));
  return { services, balances: services.accountBalances, bank, black, wallet, transaction, start, written, rate };
}
