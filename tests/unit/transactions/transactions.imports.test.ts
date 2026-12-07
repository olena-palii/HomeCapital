import { describe, it, expect } from 'vitest';
import { HEADER, importInto, row, setup } from './helpers';
import type { Services } from './helpers';

/** Header with a status. */
const WITH_STATUS = [...HEADER, 'bank_status'];
const withStatus = (values: Partial<Record<string, string>> = {}) => [...row(values), values.bank_status ?? 'Done'];

/** The ids of the transactions a list answers, by their bank ids. */
function bankIdsOf(services: Services, options: Parameters<Services['transactions']['list']>[0]) {
  return services.transactions
    .list({ ...options, sortBy: 'id', sortOrder: 'asc' })
    .items.map((transaction) => transaction.bank_transaction_id);
}

/** An import that creates T3, updates T1 with a new status, and changes the amount of T2, after one that created T1 and T2. */
function twoImports(services: Services, institutionId: number, accountId: number) {
  const first = importInto(services, institutionId, accountId, [
    WITH_STATUS,
    withStatus({ bank_transaction_id: 'T1', bank_status: 'Pending' }),
    withStatus({ bank_transaction_id: 'T2' }),
  ]).statement_import_id as number;
  const second = importInto(services, institutionId, accountId, [
    WITH_STATUS,
    withStatus({ bank_transaction_id: 'T1' }),
    withStatus({ bank_transaction_id: 'T2', original_amount: '12' }),
    withStatus({ bank_transaction_id: 'T3' }),
  ]).statement_import_id as number;
  return { first, second };
}

describe('TransactionService: transactions by statement import', () => {
  it('lists the transactions an import created, updated, or changed', () => {
    const { services, mono, black } = setup();
    const { first, second } = twoImports(services, mono.id, black.id);
    expect(bankIdsOf(services, { statement_import_id: [second] })).toEqual(['T1', 'T2', 'T3']);
    expect(bankIdsOf(services, { statement_import_id: [first] })).toEqual(['T1', 'T2']);
  });

  it('with an operation lists only the transactions written that way', () => {
    const { services, mono, black } = setup();
    const { second } = twoImports(services, mono.id, black.id);
    expect(bankIdsOf(services, { statement_import_id: [second], operation: ['updated'] })).toEqual(['T1']);
    expect(bankIdsOf(services, { statement_import_id: [second], operation: ['created', 'changed'] })).toEqual([
      'T2',
      'T3',
    ]);
  });

  it('an operation without an import filters nothing', () => {
    const { services, mono, black } = setup();
    twoImports(services, mono.id, black.id);
    expect(bankIdsOf(services, { operation: ['updated'] })).toEqual(['T1', 'T2', 'T3']);
  });

  it('history answers the imports that wrote a transaction, newest first, with each field before and after', () => {
    const { services, mono, black } = setup();
    const { first, second } = twoImports(services, mono.id, black.id);
    const t2 = services.transactions.list({ search: 'T2' }).items[0];
    expect(services.transactions.history(t2.id)).toMatchObject([
      {
        statement_import_id: second,
        file_name: 'statement.csv',
        operation: 'changed',
        changes: [{ field: 'original_amount', before: 10, after: 12 }],
      },
      { statement_import_id: first, operation: 'created', changes: [] },
    ]);
  });

  it('a transaction stored before this release or by Import All has no history', () => {
    const { services } = setup();
    services.transactions.import([
      ['date', 'institution', 'account', 'account_number', 'original_amount', 'original_currency'],
      ['2026-03-01', 'Monobank', 'Black', '1234', '5', 'EUR'],
    ]);
    const [transaction] = services.transactions.list().items;
    expect(services.transactions.history(transaction.id)).toEqual([]);
    expect(services.statementImports.list().total).toBe(0);
  });

  it('relations of a transaction count the imports that wrote it', () => {
    const { services, mono, black } = setup();
    twoImports(services, mono.id, black.id);
    const t1 = services.transactions.list({ search: 'T1' }).items[0];
    const t3 = services.transactions.list({ search: 'T3' }).items[0];
    expect(services.transactions.relations(t1.id)).toEqual([{ table: 'statement_imports', count: 2, currencies: [] }]);
    expect(services.transactions.relations(t3.id)).toEqual([{ table: 'statement_imports', count: 1, currencies: [] }]);
  });
});
