import { describe, it, expect } from 'vitest';
import { unwrap } from '../helpers';
import { connect, connectionOf, operation, setup, transactionsOf } from './helpers';

describe('BankConnectionService disconnect', () => {
  it('disconnect deletes the connection and its secret, and keeps its transactions and statements', async () => {
    const { services, bank, secrets } = setup();
    bank.operationsOf = () => [operation()];
    await connect(services);

    unwrap(services.bankConnections.disconnect(connectionOf(services).id));

    expect(services.bankConnections.state().connections).toEqual([]);
    expect(secrets.entries.size).toBe(0);
    expect(transactionsOf(services)).toHaveLength(1);
    expect(services.statementImports.list({}).items).toHaveLength(1);
  });

  it('Import from after a disconnect is the last day a sync read, which it may have read only in part', async () => {
    const { services, bank, clock } = setup();
    bank.operationsOf = () => [operation()];
    await connect(services);
    const account = services.accounts.choices().find((choice) => choice.name === 'black UAH •• 1234');
    unwrap(services.bankConnections.disconnect(connectionOf(services).id));
    clock.now = new Date('2026-12-23T12:00:00Z');

    expect(services.bankConnections.importFrom('monobank', account?.id ?? null)).toBe('2026-12-21');
  });
});
