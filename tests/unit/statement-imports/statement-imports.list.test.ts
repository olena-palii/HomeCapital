import { describe, it, expect } from 'vitest';
import { unwrap } from '../helpers';
import { NOW } from '../balances/helpers';
import { HEADER, addBank, importInto, row, setup } from '../transactions/helpers';
import type { Services } from '../transactions/helpers';

const HEADER_NAMING_ACCOUNT_BY_NUMBER = [
  'date',
  'account_number',
  'original_amount',
  'original_currency',
  'bank_transaction_id',
];

function importOneRowIntoBlack(
  services: Services,
  ids: { mono: number; black: number },
  values: Partial<Record<string, string>> = {},
  options: Parameters<typeof importInto>[4] = {},
): number {
  return importInto(services, ids.mono, ids.black, [HEADER, row(values)], options).statement_import_id as number;
}

function fileNamesListed(services: Services, options: Parameters<Services['statementImports']['list']>[0] = {}) {
  return services.statementImports.list(options).items.map((statementImport) => statementImport.file_name);
}

describe('StatementImportService.list', () => {
  it('lists the imports newest first with the counts of created, updated, and changed', () => {
    const { services, mono, black } = setup();
    const ids = { mono: mono.id, black: black.id };
    const first = importOneRowIntoBlack(services, ids, { bank_transaction_id: 'T1' }, { file_name: 'one.csv' });
    const second = importOneRowIntoBlack(
      services,
      ids,
      { bank_transaction_id: 'T1', original_amount: '11' },
      { file_name: 'two.csv' },
    );
    expect(
      services.statementImports.list().items.map(({ id, file_name, created, updated, changed }) => ({
        id,
        file_name,
        created,
        updated,
        changed,
      })),
    ).toEqual([
      { id: second, file_name: 'two.csv', created: 0, updated: 0, changed: 1 },
      { id: first, file_name: 'one.csv', created: 1, updated: 0, changed: 0 },
    ]);
  });

  it('lists only the statements that wrote something, or only those that wrote nothing, when asked by empty', () => {
    const { services, mono, black } = setup();
    const ids = { mono: mono.id, black: black.id };
    importOneRowIntoBlack(services, ids, { bank_transaction_id: 'T1' }, { file_name: 'wrote.csv' });
    importOneRowIntoBlack(services, ids, { bank_transaction_id: 'T1' }, { file_name: 'again.csv' });

    expect(fileNamesListed(services, { empty: false })).toEqual(['wrote.csv']);
    expect(fileNamesListed(services, { empty: true })).toEqual(['again.csv']);
    expect(fileNamesListed(services)).toHaveLength(2);
  });

  it('lists only the statements of files, or only those of bank syncs, when asked by synced', () => {
    const { services, mono, black } = setup();
    const ids = { mono: mono.id, black: black.id };
    importOneRowIntoBlack(services, ids, { bank_transaction_id: 'T1' }, { file_name: 'file.csv' });
    importOneRowIntoBlack(services, ids, { bank_transaction_id: 'T2' }, { file_name: 'Monobank sync', fetched: true });

    expect(fileNamesListed(services, { synced: false })).toEqual(['file.csv']);
    expect(fileNamesListed(services, { synced: true })).toEqual(['Monobank sync']);
    expect(fileNamesListed(services)).toHaveLength(2);
  });

  it('names the account of a file with one account and counts the accounts of a file with several', () => {
    const { services, mono, black } = setup();
    importOneRowIntoBlack(services, { mono: mono.id, black: black.id });
    importInto(services, mono.id, undefined, [
      HEADER_NAMING_ACCOUNT_BY_NUMBER,
      ['2026-03-01', '1234', '1', 'EUR', ''],
      ['2026-03-02', '5678', '1', 'EUR', ''],
    ]);
    expect(services.statementImports.list().items.map(({ accounts, account }) => ({ accounts, account }))).toEqual([
      { accounts: 2, account: null },
      { accounts: 1, account: 'Monobank - Black EUR 26••••1234' },
    ]);
  });

  it('the period runs from the earliest start to the latest end of its statements', () => {
    const { services, mono, black } = setup();
    importOneRowIntoBlack(
      services,
      { mono: mono.id, black: black.id },
      {},
      { period: { from: '2026-03-01', to: '2026-03-31' } },
    );
    expect(
      services.statementImports.list().items.map(({ period_from, period_to }) => [period_from, period_to]),
    ).toEqual([['2026-03-01', '2026-03-31']]);
  });

  it('filters by institution', () => {
    const { services, mono, black } = setup();
    const wise = addBank(services, 'Wise');
    const card = unwrap(services.accounts.create({ institution_id: wise.id, name: 'Card', currency: 'EUR' }));
    importOneRowIntoBlack(services, { mono: mono.id, black: black.id }, {}, { file_name: 'mono.csv' });
    importInto(services, wise.id, card.id, [HEADER, row()], { file_name: 'wise.csv' });
    expect(fileNamesListed(services, { institution_id: [wise.id] })).toEqual(['wise.csv']);
  });

  it('filters by a period: an import with a day in the range is kept', () => {
    const { services, mono, black } = setup();
    const ids = { mono: mono.id, black: black.id };
    importOneRowIntoBlack(
      services,
      ids,
      { date: '2025-12-20' },
      { file_name: 'december.csv', period: { from: '2025-12-01', to: '2026-01-10' } },
    );
    importOneRowIntoBlack(
      services,
      ids,
      { date: '2025-11-20' },
      { file_name: 'november.csv', period: { from: '2025-11-01', to: '2025-11-30' } },
    );
    importOneRowIntoBlack(services, ids, { date: '2026-03-10' }, { file_name: 'march.csv' });
    expect(fileNamesListed(services, { period: { from: '2026-01-01', to: '2026-12-31' } })).toEqual([
      'march.csv',
      'december.csv',
    ]);
  });

  it('filters by account and by transaction', () => {
    const { services, mono, black, main } = setup();
    importOneRowIntoBlack(
      services,
      { mono: mono.id, black: black.id },
      { bank_transaction_id: 'T1' },
      { file_name: 'black.csv' },
    );
    importInto(
      services,
      mono.id,
      undefined,
      [HEADER_NAMING_ACCOUNT_BY_NUMBER, ['2026-03-01', '5678', '1', 'EUR', '']],
      {
        file_name: 'main.csv',
      },
    );
    importOneRowIntoBlack(
      services,
      { mono: mono.id, black: black.id },
      { bank_transaction_id: 'T1', original_amount: '11' },
      { file_name: 'again.csv' },
    );
    const [transaction] = services.transactions.list({ account_id: [black.id] }).items;
    expect(fileNamesListed(services, { account_id: [main.id] })).toEqual(['main.csv']);
    expect(fileNamesListed(services, { transaction_id: [transaction.id] })).toEqual(['again.csv', 'black.csv']);
  });

  it('filters by the imports asked for, and an empty list filters nothing', () => {
    const { services, mono, black } = setup();
    const ids = { mono: mono.id, black: black.id };
    const first = importOneRowIntoBlack(services, ids, { bank_transaction_id: 'T1' }, { file_name: 'one.csv' });
    importOneRowIntoBlack(services, ids, { bank_transaction_id: 'T2' }, { file_name: 'two.csv' });
    const third = importOneRowIntoBlack(services, ids, { bank_transaction_id: 'T3' }, { file_name: 'three.csv' });
    expect(fileNamesListed(services, { import_id: [first, third] })).toEqual(['three.csv', 'one.csv']);
    expect(fileNamesListed(services, { import_id: [] })).toEqual(['three.csv', 'two.csv', 'one.csv']);
  });

  it('an empty list of accounts or of transactions filters nothing', () => {
    const { services, mono, black } = setup();
    const ids = { mono: mono.id, black: black.id };
    importOneRowIntoBlack(services, ids, { bank_transaction_id: 'T1' }, { file_name: 'one.csv' });
    importOneRowIntoBlack(services, ids, { bank_transaction_id: 'T2' }, { file_name: 'two.csv' });
    expect(fileNamesListed(services, { account_id: [] })).toEqual(['two.csv', 'one.csv']);
    expect(fileNamesListed(services, { transaction_id: [] })).toEqual(['two.csv', 'one.csv']);
    expect(fileNamesListed(services, { account_id: [], transaction_id: [] })).toEqual(['two.csv', 'one.csv']);
  });

  it('searches by file name', () => {
    const { services, mono, black } = setup();
    importOneRowIntoBlack(services, { mono: mono.id, black: black.id }, {}, { file_name: 'march.csv' });
    importOneRowIntoBlack(
      services,
      { mono: mono.id, black: black.id },
      { bank_description: 'Tea' },
      { file_name: 'april.csv' },
    );
    expect(fileNamesListed(services, { search: 'apr' })).toEqual(['april.csv']);
  });

  it('get answers the statements of an import, each with its account, period, and counts', () => {
    const { services, mono, black, main } = setup();
    importInto(services, mono.id, undefined, [
      HEADER_NAMING_ACCOUNT_BY_NUMBER,
      ['2026-03-01', '1234', '1', 'EUR', 'T1'],
    ]);
    const id = importInto(
      services,
      mono.id,
      undefined,
      [
        HEADER_NAMING_ACCOUNT_BY_NUMBER,
        ['2026-03-01', '1234', '2', 'EUR', 'T1'],
        ['2026-03-02', '5678', '1', 'EUR', 'T2'],
      ],
      { file_name: 'both.csv', period: { from: '2026-03-01', to: '2026-03-31' } },
    ).statement_import_id as number;
    const details = services.statementImports.get(id);
    expect(details).toMatchObject({ id, file_name: 'both.csv', accounts: 2, account: null });
    expect(details?.statements).toMatchObject([
      {
        account_id: black.id,
        account: 'Monobank - Black EUR 26••••1234',
        period_from: '2026-03-01',
        period_to: '2026-03-31',
        created: 0,
        updated: 0,
        changed: 1,
      },
      {
        account_id: main.id,
        account: 'Monobank - Main 26••••5678',
        period_from: '2026-03-01',
        period_to: '2026-03-31',
        created: 1,
        updated: 0,
        changed: 0,
      },
    ]);
  });

  it('choices answers the imports newest first with file name and time', () => {
    const { services, mono, black } = setup();
    const ids = { mono: mono.id, black: black.id };
    const first = importOneRowIntoBlack(services, ids, {}, { file_name: 'march.csv' });
    const second = importOneRowIntoBlack(services, ids, { bank_description: 'Tea' }, { file_name: 'april.csv' });
    const time = Math.floor(NOW.getTime() / 1000);
    expect(services.statementImports.choices()).toEqual([
      { id: second, file_name: 'april.csv', imported_at: time },
      { id: first, file_name: 'march.csv', imported_at: time },
    ]);
  });

  it('relations answer transactions once per operation that has rows, with its count', () => {
    const { services, mono, black } = setup();
    importInto(services, mono.id, black.id, [
      [...HEADER, 'bank_status'],
      [...row({ bank_transaction_id: 'T1' }), 'Pending'],
      [...row({ bank_transaction_id: 'T2' }), 'Done'],
    ]);
    const id = importInto(services, mono.id, black.id, [
      [...HEADER, 'bank_status'],
      [...row({ bank_transaction_id: 'T1' }), 'Done'],
      [...row({ bank_transaction_id: 'T2', original_amount: '12' }), 'Done'],
      [...row({ bank_transaction_id: 'T3' }), 'Done'],
    ]).statement_import_id as number;
    expect(services.statementImports.relations(id)).toEqual([
      { table: 'transactions', operation: 'created', count: 1, currencies: [] },
      { table: 'transactions', operation: 'updated', count: 1, currencies: [] },
      { table: 'transactions', operation: 'changed', count: 1, currencies: [] },
    ]);
  });

  it('exports the selected imports with the columns of the page', () => {
    const { services, mono, black } = setup();
    const id = importOneRowIntoBlack(services, { mono: mono.id, black: black.id }, {}, { file_name: 'march.csv' });
    importInto(services, mono.id, undefined, [
      HEADER_NAMING_ACCOUNT_BY_NUMBER,
      ['2026-03-01', '1234', '1', 'EUR', ''],
      ['2026-03-02', '5678', '1', 'EUR', ''],
    ]);
    const columns = [
      'imported_at',
      'file_name',
      'institution',
      'accounts',
      'period_from',
      'period_to',
      'created',
      'updated',
      'changed',
    ] as const;
    expect(unwrap(services.statementImports.export({ sortBy: 'id', sortOrder: 'asc' }, [...columns]))).toEqual([
      [...columns],
      [
        '2026-03-15 12:00',
        'march.csv',
        'Monobank',
        'Monobank - Black EUR 26••••1234',
        '2026-03-10',
        '2026-03-10',
        '1',
        '0',
        '0',
      ],
      ['2026-03-15 12:00', 'statement.csv', 'Monobank', '2', '2026-03-01', '2026-03-02', '2', '0', '0'],
    ]);
    expect(unwrap(services.statementImports.export([id], ['file_name']))).toEqual([['file_name'], ['march.csv']]);
  });
});
