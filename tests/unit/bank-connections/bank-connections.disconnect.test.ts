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
});
