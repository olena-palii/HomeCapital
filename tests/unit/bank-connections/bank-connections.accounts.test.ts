import { describe, it, expect } from 'vitest';
import { unwrap } from '../helpers';
import {
  addAccount,
  addBank,
  bankAccount,
  connect,
  connectionOf,
  idle,
  mapping,
  secondsOf,
  setup,
  syncAgain,
} from './helpers';

describe('BankConnectionService accounts', () => {
  it('updateAccounts maps a new account, which the next sync reads from its Import from', async () => {
    const { services, bank } = setup();
    bank.accounts = [bankAccount(), bankAccount({ id: 'second', label: 'white UAH', iban: null })];
    await connect(services);
    const { id, institution_id } = connectionOf(services);
    const white = addAccount(services, { institution_id, name: 'White' });
    bank.reads = [];

    const state = unwrap(
      services.bankConnections.updateAccounts(id, [
        mapping({ provider_account_id: 'second', account_id: white.id, sync_from: '2026-12-15' }),
      ]),
    );
    await syncAgain(services);

    expect(state.accounts_synced).toBe(2);
    expect(bank.reads.find((read) => read.accountId === 'second')?.from).toBe(secondsOf('2026-12-14T22:00:00Z'));
    await idle(services);
  });

  it('a deleted account of the app leaves its bank account at Do not sync', async () => {
    const { services } = setup();
    await connect(services);
    const [link] = services.bankConnections.accounts(connectionOf(services).id);

    unwrap(services.accounts.delete(link.account_id as number));

    expect(services.bankConnections.accounts(connectionOf(services).id)[0].account_id).toBeNull();
    expect(connectionOf(services).accounts_synced).toBe(0);
  });

  it('an institution with a connection cannot be deleted', async () => {
    const { services } = setup();
    await connect(services, [mapping({ account_id: null })]);

    expect(services.institutions.delete(connectionOf(services).institution_id)).toMatchObject({ ok: false });
  });

  it('a multi bank account mapped to an account with a currency is refused', async () => {
    const { services } = setup();
    const wiseBank = addBank(services, 'Wise');
    const withCurrency = addAccount(services, { institution_id: wiseBank.id, name: 'Euro', currency: 'EUR' });
    await connect(services, [mapping({ provider_account_id: '1001', account_id: null })], 'wise');
    const { id } = connectionOf(services);

    const refused = services.bankConnections.updateAccounts(id, [
      mapping({ provider_account_id: '1001', account_id: withCurrency.id }),
    ]);

    expect(refused).toEqual({
      ok: false,
      issues: [{ field: 'accounts', message: 'Account must hold several currencies' }],
    });
  });
});
