import { describe, it, expect } from 'vitest';
import { ClientError } from '@services/clients/errors';
import { unwrap } from '../helpers';
import { bankAccount, connect, idle, mapping, setup } from './helpers';

describe('BankConnectionService at start', () => {
  it('syncDue syncs every connection but those that wait or have no token', async () => {
    const { services, bank, secrets } = setup();
    const connectAs = async (id: string, token: string) => {
      bank.accounts = [bankAccount({ id, label: id, iban: null })];
      const { draft } = unwrap(await services.bankConnections.check('monobank', token));
      const accounts = [mapping({ provider_account_id: id })];
      unwrap(services.bankConnections.connect(draft, { institution_id: null, accounts }));
      await idle(services);
    };
    await connectAs('first', 'ok-1');
    await connectAs('waits', 'waits');
    await connectAs('no-token', 'lost');
    await connectAs('last', 'ok-2');
    bank.clientError = ({ token }) =>
      token === 'waits' ? new ClientError('throttled', 'HTTP 429', 60_000) : undefined;
    unwrap(services.bankConnections.sync(services.bankConnections.state().connections[1].id));
    await idle(services);
    for (const [key, token] of secrets.entries) if (token === 'lost') secrets.entries.delete(key);
    bank.clientCalls = [];

    await services.bankConnections.syncDue();

    expect(bank.clientCalls.map((session) => session.token)).toEqual(['ok-1', 'ok-2']);
  });

  it('connect of one account only maps it', async () => {
    const { services } = setup();
    await connect(services);
    expect(services.bankConnections.state().connections).toHaveLength(1);
  });
});
