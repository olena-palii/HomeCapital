import { CASH_INSTITUTION_ID, createServices } from '@services';
import { memoryDb } from '@db';
import type { DrizzleDB } from '@db';
import { unwrap } from '../helpers';
import { FakeRatesClient, NOW } from '../rates/helpers';

export { NOW };

export function newBalanceServices(db: DrizzleDB = memoryDb(), now: () => Date = () => NOW) {
  return createServices(db, new FakeRatesClient(() => undefined), now);
}

export type BalanceServices = ReturnType<typeof newBalanceServices>;

export function addBank(services: BalanceServices, name: string) {
  return unwrap(services.institutions.create({ name, kind: 'bank' }));
}

export function addAccount(services: BalanceServices, input: Record<string, unknown> = {}) {
  return unwrap(services.accounts.create({ institution_id: CASH_INSTITUTION_ID, name: 'Wallet', ...input }));
}

export function mainAccount(services: BalanceServices, institutionId: number = CASH_INSTITUTION_ID) {
  const createdOnFirstUse = services.accounts
    .choices()
    .find((a) => a.institution_id === institutionId && a.name === 'Main');
  return createdOnFirstUse ?? addAccount(services, { institution_id: institutionId, name: 'Main' });
}

export function addBalance(services: BalanceServices, input: Record<string, unknown> = {}) {
  const { institution_id, ...rest } = input;
  return unwrap(
    services.balances.create({
      date: '2026-03-10',
      original_amount: 10,
      original_currency: 'EUR',
      account_id: mainAccount(services, institution_id as number | undefined).id,
      ...rest,
    }),
  );
}

export function addRate(services: BalanceServices, date: string, from: string, to: string, rate: number) {
  unwrap(services.rates.create({ date, from_currency: from, to_currency: to, rate }));
}
