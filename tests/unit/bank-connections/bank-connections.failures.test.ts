import { describe, it, expect } from 'vitest';
import { ClientError } from '@services/clients/errors';
import type { FetchedBankOperation } from '@services/clients/banks/client';
import { unwrap } from '../helpers';
import {
  NOW,
  connect,
  connectionOf,
  idle,
  mapping,
  operation,
  secondsOf,
  setup,
  syncAgain,
  transactionsOf,
} from './helpers';

const inWindow = (from: number) => operation({ id: `op-${from}`, time: from + 100, description: `at ${from}` });

describe('BankConnectionService failures', () => {
  it('a failure in the third window keeps the transactions and the statements of the first two, and the next sync goes on from there', async () => {
    const { services, bank } = setup();
    let fail = true;
    bank.operationsOf = ({ from }) => {
      if (fail && bank.reads.length === 3) throw new ClientError('server', 'HTTP 503');
      return [inWindow(from)];
    };

    await connect(services, [mapping({ sync_from: '2026-10-01' })]);

    expect(transactionsOf(services)).toHaveLength(2);
    expect(connectionOf(services)).toMatchObject({ problem: { kind: 'bank-error' }, last_sync_at: null });

    expect(services.statementImports.list({}).items).toHaveLength(2);
    fail = false;
    bank.reads = [];
    await syncAgain(services);
    expect(bank.reads[0].from).toBe(secondsOf('2026-11-24T22:00:00Z'));
    expect(connectionOf(services).problem).toBeNull();
  });

  it('a refused token sets the problem token-refused, and changeToken clears it', async () => {
    const { services, bank } = setup();
    await connect(services);
    bank.clientError = ({ token }) =>
      token === 'token-1' ? new ClientError('client', 'HTTP 401', undefined, 401) : undefined;

    await syncAgain(services);
    expect(connectionOf(services).problem).toEqual({ kind: 'token-refused', retry_at: null });

    unwrap(await services.bankConnections.changeToken(connectionOf(services).id, 'token-2'));
    expect(connectionOf(services).problem).toBeNull();
  });

  it('a throttled sync sets the time to wait, and sync before that time is refused without a request', async () => {
    const { services, bank, clock } = setup();
    await connect(services);
    bank.clientError = () => new ClientError('throttled', 'HTTP 429', 60_000);
    await syncAgain(services);
    const retry_at = new Date(NOW.getTime() + 60_000).toISOString();
    expect(connectionOf(services).problem).toEqual({ kind: 'throttled', retry_at });
    const asked = bank.clientCalls.length;

    expect(services.bankConnections.sync(connectionOf(services).id)).toMatchObject({ ok: false });
    expect(bank.clientCalls).toHaveLength(asked);

    clock.now = new Date(NOW.getTime() + 61_000);
    bank.clientError = () => undefined;
    await syncAgain(services);
    expect(connectionOf(services).problem).toBeNull();
  });

  it('a connection whose secret is missing has the problem token-missing and is not asked for', async () => {
    const { services, bank, secrets } = setup();
    await connect(services);
    secrets.entries.clear();
    const asked = bank.clientCalls.length;

    expect(connectionOf(services).problem).toEqual({ kind: 'token-missing', retry_at: null });
    expect(services.bankConnections.sync(connectionOf(services).id)).toMatchObject({ ok: false });
    await services.bankConnections.syncDue();
    expect(bank.clientCalls).toHaveLength(asked);
  });

  it('stop ends a running sync before its next request, and nothing more is written', async () => {
    const { services, bank } = setup();
    let release: (operations: FetchedBankOperation[]) => void = () => {};
    bank.operationsOf = () => new Promise((resolve) => (release = resolve));
    const { draft } = unwrap(await services.bankConnections.check('monobank', 'token-1'));
    const choice = { institution_id: null, accounts: [mapping({ sync_from: '2026-10-01' })] };
    unwrap(services.bankConnections.connect(draft, choice));
    while (bank.reads.length === 0) await new Promise((resolve) => setImmediate(resolve));

    services.bankConnections.stop();
    release([operation({ time: secondsOf('2026-10-02T00:00:00Z') })]);
    await idle(services);

    expect(bank.reads).toHaveLength(1);
    expect(transactionsOf(services)).toEqual([]);
    expect(connectionOf(services)).toMatchObject({ problem: null, last_sync_at: null });
  });
});
