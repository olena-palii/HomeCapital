import { describe, it, expect } from 'vitest';
import { unwrap } from '../helpers';
import { NOW } from '../balances/helpers';
import { HEADER, addAccount, importInto, importSteps, row, setup, stepOf } from '../transactions/helpers';
import type { Services } from '../transactions/helpers';

const HEADER_WITH_STATUS_AND_CATEGORY = [...HEADER, 'bank_status', 'bank_category'];
const full = (values: Partial<Record<string, string>> = {}) => [
  ...row(values),
  values.bank_status ?? 'Done',
  values.bank_category ?? '',
];

function countsOfEachImportOldestFirst(services: Services) {
  return services.statementImports
    .list({ size: 100, sortBy: 'id', sortOrder: 'asc' })
    .items.map(({ created, updated, changed }) => ({ created, updated, changed }));
}

function idOfTheOnlyTransaction(services: Services): number {
  const [transaction] = services.transactions.list().items;
  return transaction.id;
}

function statementsOf(services: Services, importId: number) {
  return services.statements
    .list({ size: 100 })
    .items.filter((statement) => statement.import_id === importId)
    .map(({ account_id, period_from, period_to }) => ({ account_id, period_from, period_to }));
}

describe('StatementImportService: an import is recorded', () => {
  it('an imported file is listed as a statement import with its file name, institution, and time', () => {
    const { services, mono, black } = setup();
    importInto(services, mono.id, black.id, [HEADER, row()], { file_name: 'march.csv' });
    expect(
      services.statementImports.list().items.map(({ file_name, institution_id, institution_name, imported_at }) => ({
        file_name,
        institution_id,
        institution_name,
        imported_at,
      })),
    ).toEqual([
      {
        file_name: 'march.csv',
        institution_id: mono.id,
        institution_name: 'Monobank',
        imported_at: Math.floor(NOW.getTime() / 1000),
      },
    ]);
  });

  it('a file with rows of several accounts has one statement per account', () => {
    const { services, mono, black, main } = setup();
    const header = ['date', 'account_number', 'original_amount', 'original_currency'];
    const result = importInto(services, mono.id, undefined, [
      header,
      ['2026-03-01', '1234', '1', 'EUR'],
      ['2026-03-04', '5678', '1', 'EUR'],
    ]);
    expect(statementsOf(services, result.statement_import_id as number)).toEqual([
      { account_id: black.id, period_from: '2026-03-01', period_to: '2026-03-04' },
      { account_id: main.id, period_from: '2026-03-01', period_to: '2026-03-04' },
    ]);
  });

  it('an import that wrote other sides has a statement of each account, and the history of both transactions names the file and one row number', () => {
    const { services, mono, black } = setup();
    const binance = unwrap(services.institutions.create({ name: 'Binance', kind: 'exchange' }));
    const spot = addAccount(services, { institution_id: binance.id, name: 'Main' });
    const result = importSteps(
      services,
      mono.id,
      black.id,
      [
        stepOf([HEADER, row(), row({ date: '2026-03-12', original_amount: '-200' })], 'Transactions'),
        {
          ...stepOf(
            [
              [...HEADER, 'account_id'],
              [...row({ date: '2026-03-12', original_amount: '200' }), String(spot.id)],
            ],
            'P2P to exchange',
          ),
          positions: [2],
        },
      ],
      { file_name: 'march.csv' },
    );
    const period = { period_from: '2026-03-10', period_to: '2026-03-12' };
    expect(statementsOf(services, result.statement_import_id as number)).toEqual([
      { account_id: black.id, ...period },
      { account_id: spot.id, ...period },
    ]);
    const sides = services.transactions
      .list({ sortBy: 'id', sortOrder: 'asc' })
      .items.filter((transaction) => Math.abs(transaction.original_amount) === 200);
    expect(
      sides.map((side) => [
        side.account_id,
        services.transactions.history(side.id).map((entry) => [entry.file_name, entry.operation]),
        services.statements.historyOf(side.id).map((entry) => entry.row),
      ]),
    ).toEqual([
      [black.id, [['march.csv', 'created']], [2]],
      [spot.id, [['march.csv', 'created']], [2]],
    ]);
  });

  it('a statement is stored also when a stored statement covers the period', () => {
    const { services, mono, black } = setup();
    const march = { from: '2026-03-01', to: '2026-03-31' };
    importInto(services, mono.id, black.id, [HEADER, row()], { file_name: 'march.csv', period: march });
    const again = importInto(services, mono.id, black.id, [HEADER, row()], {
      file_name: 'again.csv',
      period: { from: '2026-03-05', to: '2026-03-20' },
    });
    expect(statementsOf(services, again.statement_import_id as number)).toEqual([
      { account_id: black.id, period_from: '2026-03-05', period_to: '2026-03-20' },
    ]);
    expect(services.statementImports.list().total).toBe(2);
  });

  it('a file whose rows all fail stores no statement import', () => {
    const { services, mono, black } = setup();
    const result = importInto(services, mono.id, black.id, [HEADER, row({ date: 'never' })]);
    expect([result.failed, result.statement_import_id]).toEqual([1, null]);
    expect(services.statementImports.list().total).toBe(0);
  });

  it('the result of an import names its statement import', () => {
    const { services, mono, black } = setup();
    const result = importInto(services, mono.id, black.id, [HEADER, row()]);
    expect(services.statementImports.list().items.map((statementImport) => statementImport.id)).toEqual([
      result.statement_import_id,
    ]);
  });

  it('a created transaction is counted as created, and a duplicate is counted nowhere', () => {
    const { services, mono, black } = setup();
    importInto(services, mono.id, black.id, [HEADER_WITH_STATUS_AND_CATEGORY, full({ bank_transaction_id: 'T1' })]);
    const again = importInto(services, mono.id, black.id, [
      HEADER_WITH_STATUS_AND_CATEGORY,
      full({ bank_transaction_id: 'T1' }),
    ]);
    expect(again.duplicates).toBe(1);
    expect(countsOfEachImportOldestFirst(services)).toEqual([
      { created: 1, updated: 0, changed: 0 },
      { created: 0, updated: 0, changed: 0 },
    ]);
  });

  it('a transaction filled by a later file is counted as updated in that import, with the fields before and after', () => {
    const { services, mono, black } = setup();
    importInto(services, mono.id, black.id, [HEADER_WITH_STATUS_AND_CATEGORY, full({ bank_transaction_id: 'T1' })]);
    const again = importInto(services, mono.id, black.id, [
      HEADER_WITH_STATUS_AND_CATEGORY,
      full({ bank_transaction_id: 'T1', bank_category: '5411' }),
    ]);
    expect(countsOfEachImportOldestFirst(services)[1]).toEqual({ created: 0, updated: 1, changed: 0 });
    const [latest] = services.transactions.history(idOfTheOnlyTransaction(services));
    expect(latest).toMatchObject({
      statement_import_id: again.statement_import_id,
      operation: 'updated',
      changes: [{ field: 'bank_category', before: null, after: '5411' }],
    });
  });

  it('a new status alone is counted as updated', () => {
    const { services, mono, black } = setup();
    importInto(services, mono.id, black.id, [
      HEADER_WITH_STATUS_AND_CATEGORY,
      full({ bank_transaction_id: 'T1', bank_status: 'Pending' }),
    ]);
    importInto(services, mono.id, black.id, [HEADER_WITH_STATUS_AND_CATEGORY, full({ bank_transaction_id: 'T1' })]);
    expect(countsOfEachImportOldestFirst(services)[1]).toEqual({ created: 0, updated: 1, changed: 0 });
    expect(services.transactions.history(idOfTheOnlyTransaction(services))[0].changes).toEqual([
      { field: 'bank_status', before: 'Pending', after: 'Done' },
    ]);
  });

  it('a transaction whose stored value the file changes is counted as changed, with the fields before and after', () => {
    const { services, mono, black } = setup();
    importInto(services, mono.id, black.id, [HEADER_WITH_STATUS_AND_CATEGORY, full({ bank_transaction_id: 'T1' })]);
    importInto(services, mono.id, black.id, [
      HEADER_WITH_STATUS_AND_CATEGORY,
      full({ bank_transaction_id: 'T1', original_amount: '11' }),
    ]);
    expect(countsOfEachImportOldestFirst(services)[1]).toEqual({ created: 0, updated: 0, changed: 1 });
    expect(services.transactions.history(idOfTheOnlyTransaction(services))[0]).toMatchObject({
      operation: 'changed',
      changes: [{ field: 'original_amount', before: 10, after: 11 }],
    });
  });

  it('a transaction has one created row and one row per later import that wrote it', () => {
    const { services, mono, black } = setup();
    const files = [
      full({ bank_transaction_id: 'T1', bank_status: 'Pending' }),
      full({ bank_transaction_id: 'T1' }),
      full({ bank_transaction_id: 'T1' }),
      full({ bank_transaction_id: 'T1', original_amount: '12' }),
    ];
    for (const file of files) importInto(services, mono.id, black.id, [HEADER_WITH_STATUS_AND_CATEGORY, file]);
    expect(services.transactions.history(idOfTheOnlyTransaction(services)).map((entry) => entry.operation)).toEqual([
      'changed',
      'updated',
      'created',
    ]);
  });

  it('a row without an id never pairs with a transaction another row of the same file wrote: each gets one write', () => {
    const { services, mono, black } = setup();
    importInto(services, mono.id, black.id, [
      HEADER_WITH_STATUS_AND_CATEGORY,
      full({ bank_transaction_id: 'T1', bank_category: '' }),
    ]);
    const result = importInto(services, mono.id, black.id, [
      HEADER_WITH_STATUS_AND_CATEGORY,
      full({ bank_transaction_id: 'T2' }),
      full({ bank_transaction_id: 'T1', bank_status: 'Booked' }),
      full({ bank_category: 'Food' }),
    ]);
    expect(services.transactions.list().total).toBe(3);
    expect(countsOfEachImportOldestFirst(services)[1]).toEqual({ created: 2, updated: 1, changed: 0 });
    const id = result.statement_import_id as number;
    const writes = services.transactions
      .list()
      .items.map(
        (transaction) =>
          services.transactions.history(transaction.id).filter((entry) => entry.statement_import_id === id).length,
      );
    expect(writes).toEqual([1, 1, 1]);
  });
});
