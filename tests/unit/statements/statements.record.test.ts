import { describe, it, expect } from 'vitest';
import { unwrap } from '../helpers';
import { HEADER, importInto, row, setup } from '../transactions/helpers';
import type { Services } from '../transactions/helpers';

/** The stored statements: last four digits of the account, file name, and period. */
function statementsOf(services: Services) {
  return unwrap(services.statements.export({}, ['last_four', 'file_name', 'period_from', 'period_to'])).slice(1);
}

describe('StatementService: the statements of an import', () => {
  it('stores a statement of the account with the file name and the earliest and latest dates of its rows', () => {
    const { services, mono, black } = setup();
    importInto(services, mono.id, black.id, [HEADER, row({ date: '2026-03-05' }), row({ date: '2026-02-20' })], {
      file_name: 'march.csv',
    });
    expect(statementsOf(services)).toEqual([['1234', 'march.csv', '2026-02-20', '2026-03-05']]);
  });

  it('stores a wider given period as given; a period that leaves a row outside rejects the import', () => {
    const { services, mono, black } = setup();
    importInto(services, mono.id, black.id, [HEADER, row({ date: '2026-03-05' })], {
      period: { from: '2026-03-01', to: '2026-03-31' },
    });
    expect(statementsOf(services)).toEqual([['1234', 'statement.csv', '2026-03-01', '2026-03-31']]);
    const narrow = services.transactions.importStatement(
      [HEADER, row({ date: '2026-02-05', bank_description: 'Tea' })],
      {
        institution_id: mono.id,
        account_id: black.id,
        file_name: 'february.csv',
        period: { from: '2026-02-10' },
      },
    );
    expect(narrow.ok ? 'ok' : narrow.issues).toEqual([
      { field: 'period', message: 'Period must include every transaction of the file' },
    ]);
    expect(services.transactions.list().total).toBe(1);
    expect(statementsOf(services)).toHaveLength(1);
  });

  it('stores one statement per account of the file, also for an account whose rows were all duplicates', () => {
    const { services, mono } = setup();
    const third = unwrap(services.accounts.create({ institution_id: mono.id, name: 'Third', last_four: '4321' }));
    const header = ['date', 'account_number', 'original_amount', 'original_currency'];
    const file = [
      header,
      ['2026-03-01', '1234', '1', 'EUR'],
      ['2026-03-02', '5678', '1', 'EUR'],
      ['2026-03-03', '4321', '1', 'EUR'],
    ];
    importInto(services, mono.id, undefined, [header, file[3]], { file_name: 'first.csv' });
    const result = importInto(services, mono.id, undefined, file, { file_name: 'all.csv' });
    expect([result.imported, result.duplicates]).toEqual([2, 1]);
    expect(statementsOf(services)).toEqual([
      ['4321', 'first.csv', '2026-03-03', '2026-03-03'],
      ['1234', 'all.csv', '2026-03-01', '2026-03-03'],
      ['5678', 'all.csv', '2026-03-01', '2026-03-03'],
      ['4321', 'all.csv', '2026-03-01', '2026-03-03'],
    ]);
    expect(third.last_four).toBe('4321');
  });

  it('stores no statement when one of the account covers the whole period, and a new one for a wider period', () => {
    const { services, mono, black } = setup();
    const march = { from: '2026-03-01', to: '2026-03-31' };
    importInto(services, mono.id, black.id, [HEADER, row()], { file_name: 'march.csv', period: march });
    importInto(services, mono.id, black.id, [HEADER, row()], {
      file_name: 'again.csv',
      period: { from: '2026-03-05', to: '2026-03-20' },
    });
    expect(statementsOf(services)).toEqual([['1234', 'march.csv', '2026-03-01', '2026-03-31']]);
    importInto(services, mono.id, black.id, [HEADER, row()], {
      file_name: 'q1.csv',
      period: { from: '2026-01-01', to: '2026-03-31' },
    });
    expect(statementsOf(services).map((statement) => statement[1])).toEqual(['march.csv', 'q1.csv']);
  });

  it('deleting transactions leaves the statements; deleting an account without transactions deletes its statements', () => {
    const { services, mono, black } = setup();
    importInto(services, mono.id, black.id, [HEADER, row()]);
    unwrap(services.transactions.batchDelete({}));
    expect(services.transactions.list().total).toBe(0);
    expect(statementsOf(services)).toHaveLength(1);
    unwrap(services.accounts.delete(black.id));
    expect(statementsOf(services)).toEqual([]);
  });

  it('a period side that is not a date, or a start after the end, rejects the import and stores nothing', () => {
    const { services, mono, black } = setup();
    const file = [HEADER, row({ date: '2026-03-05' })];
    const options = { institution_id: mono.id, account_id: black.id, file_name: 'march.csv' };
    for (const period of [{ from: '01.03.2026' }, { to: '2026-02-30' }, { from: '2026-03-31', to: '2026-03-01' }]) {
      const result = services.transactions.importStatement(file, { ...options, period });
      expect(result.ok ? 'ok' : result.issues.map((issue) => issue.field)).toEqual(['period']);
    }
    const reversed = services.transactions.importStatement(file, {
      ...options,
      period: { from: '2026-03-31', to: '2026-03-01' },
    });
    expect(reversed.ok ? 'ok' : reversed.issues.map((issue) => issue.message)).toEqual([
      'Statement To must not be before Statement From',
    ]);
    expect(services.transactions.list().total).toBe(0);
    expect(statementsOf(services)).toEqual([]);
  });
});
