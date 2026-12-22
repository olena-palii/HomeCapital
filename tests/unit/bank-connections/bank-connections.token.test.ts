import { describe, it, expect } from 'vitest';
import { unwrap } from '../helpers';
import { bankAccount, connect, connectionOf, draftOf, mapping, setup, syncAgain, wiseAccount } from './helpers';

describe('BankConnectionService changeToken', () => {
  it('changeToken with a token of another client is refused, and the stored secret stays', async () => {
    const { services, bank, secrets } = setup();
    await connect(services);
    bank.accounts = [bankAccount({ id: 'stranger' })];

    const result = await services.bankConnections.changeToken(connectionOf(services).id, 'token-2');

    expect(result).toEqual({
      ok: false,
      issues: [{ field: 'token', message: 'This token is of another Monobank client' }],
    });
    expect([...secrets.entries.values()]).toEqual(['token-1']);
  });

  it('changeToken of a Wise connection names Wise in the refusal', async () => {
    const { services, wise } = setup();
    await connect(services, [mapping({ provider_account_id: '1001', account_id: 'new' })], 'wise');
    wise.accounts = [wiseAccount({ id: 'stranger' })];

    const result = await services.bankConnections.changeToken(connectionOf(services).id, 'token-2');

    expect(result).toEqual({
      ok: false,
      issues: [{ field: 'token', message: 'This token is of another Wise client' }],
    });
  });

  it('changeToken replaces the secret under the same key', async () => {
    const { services, secrets } = setup();
    await connect(services);
    const keys = [...secrets.entries.keys()];

    unwrap(await services.bankConnections.changeToken(connectionOf(services).id, 'token-2'));

    expect([...secrets.entries]).toEqual([[keys[0], 'token-2']]);
  });

  it('every request of one token has one owner, and another token has another', async () => {
    const { services, bank } = setup();
    await connect(services);
    await draftOf(services, 'token-1');
    unwrap(await services.bankConnections.changeToken(connectionOf(services).id, 'token-2'));
    await syncAgain(services);

    const ownersOf = (token: string) => [
      ...new Set([...bank.clientCalls, ...bank.reads].filter((call) => call.token === token).map((call) => call.owner)),
    ];
    expect(ownersOf('token-1')).toHaveLength(1);
    expect(ownersOf('token-2')).toHaveLength(1);
    expect(ownersOf('token-1')).not.toEqual(ownersOf('token-2'));
    expect(ownersOf('token-1')[0]).not.toContain('token-1');
  });
});
