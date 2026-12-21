import { describe, it, expect } from 'vitest';
import { ClientError } from '@services/clients/errors';
import { unwrap } from '../helpers';
import { addAccount, addBank, bankAccount, draftOf, mapping, setup } from './helpers';

describe('BankConnectionService refusals', () => {
  it('a token the bank refuses fails check on the field token and stores nothing', async () => {
    const { services, bank, secrets } = setup();
    bank.clientError = () => new ClientError('client', 'HTTP 403', undefined, 403);

    const result = await services.bankConnections.check('monobank', 'wrong');

    expect(result).toEqual({
      ok: false,
      issues: [{ field: 'token', message: 'token-refused', problem: { kind: 'token-refused', retry_at: null } }],
    });
    expect(services.bankConnections.state().connections).toEqual([]);
    expect(secrets.entries.size).toBe(0);
  });

  it('connect with an unknown or expired draft fails with Check the token again', async () => {
    const { services, clock } = setup();
    const again = { ok: false, issues: [{ message: 'Check the token again' }] };
    const choice = { institution_id: null, accounts: [mapping()] };
    const { draft } = await draftOf(services);

    expect(services.bankConnections.connect('unknown', choice)).toEqual(again);
    clock.now = new Date(clock.now.getTime() + 10 * 60_000);
    expect(services.bankConnections.connect(draft, choice)).toEqual(again);
  });

  it('an account of another institution, of another currency, or mapped twice is refused on the field accounts', async () => {
    const { services, bank } = setup();
    const mono = addBank(services);
    const other = addBank(services, 'Privat');
    const black = addAccount(services, { institution_id: mono.id });
    const euro = addAccount(services, { institution_id: mono.id, name: 'Euro', currency: 'EUR' });
    const foreign = addAccount(services, { institution_id: other.id });
    bank.accounts = [bankAccount(), bankAccount({ id: 'second', iban: null })];
    const { draft } = await draftOf(services);
    const connectWith = (accounts: ReturnType<typeof mapping>[]) =>
      services.bankConnections.connect(draft, { institution_id: mono.id, accounts });
    const onAccounts = { ok: false, issues: [{ field: 'accounts' }] };

    expect(connectWith([mapping({ account_id: foreign.id })])).toMatchObject(onAccounts);
    expect(connectWith([mapping({ account_id: euro.id })])).toMatchObject(onAccounts);
    expect(
      connectWith([
        mapping({ account_id: black.id }),
        mapping({ provider_account_id: 'second', account_id: black.id }),
      ]),
    ).toMatchObject(onAccounts);
    expect(services.bankConnections.state().connections).toEqual([]);
    expect(unwrap(connectWith([mapping({ account_id: black.id })])).accounts_synced).toBe(1);
  });

  it('while the store is unavailable, state says why and check is refused', async () => {
    const { services, bank, secrets } = setup();
    secrets.blocked = 'demo';

    expect(services.bankConnections.state().unavailable).toBe('demo');
    await expect(services.bankConnections.check('monobank', 'token')).resolves.toMatchObject({ ok: false });
    expect(bank.clientCalls).toEqual([]);
  });

  it('a token with a character a header cannot carry is refused without reaching the bank', async () => {
    const { services, bank } = setup();

    const result = await services.bankConnections.check('monobank', 'token\nsecond');

    expect(result).toMatchObject({ ok: false, issues: [{ field: 'token', problem: { kind: 'token-refused' } }] });
    expect(bank.clientCalls).toEqual([]);
  });
});
