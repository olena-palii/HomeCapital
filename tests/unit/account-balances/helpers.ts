import { CASH_INSTITUTION_ID, createServices } from '@services';
import { memoryDb } from '@db';
import { unwrap } from '../helpers';
import { FakeRatesClient, NOW } from '../rates/helpers';
import { importOperations, setStartBalance } from './statements';

export { unwrap };

export function balanceSetup(now: Date = NOW) {
  const services = createServices(memoryDb(), new FakeRatesClient(() => undefined), () => now);
  const bank = unwrap(services.institutions.create({ name: 'Monobank', kind: 'bank' }));
  const black = unwrap(services.accounts.create({ institution_id: bank.id, name: 'Black' }));
  const wallet = unwrap(services.accounts.create({ institution_id: CASH_INSTITUTION_ID, name: 'Wallet' }));
  const transaction = (accountId: number, date: string, amount: number, currency = 'EUR') =>
    importOperations(services, accountId, [{ date, amount, currency }]);
  const start = (accountId: number, date: string, amount: number, currency = 'EUR') =>
    setStartBalance(services, accountId, { date, amount, currency });
  const written = (accountId: number, date: string, original_amount: number, original_currency = 'EUR') =>
    unwrap(services.balances.create({ date, original_amount, original_currency, account_id: accountId }));
  const rate = (date: string, from: string, to: string, value: number) =>
    unwrap(services.rates.create({ date, from_currency: from, to_currency: to, rate: value }));
  return { services, balances: services.accountBalances, bank, black, wallet, transaction, start, written, rate };
}
