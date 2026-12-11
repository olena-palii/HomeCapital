import { describe, it, expect } from 'vitest';
import type { StatementImportOptions } from '@services';
import { HEADER, importInto, importSteps, picked, row, setup, stepOf } from './helpers';

/** A file of these rows, dated by the given dates, each described by its number: `1`, `2`, and so on. */
const dated = (...dates: string[]) => [
  HEADER,
  ...dates.map((date, i) => row({ date, bank_description: String(i + 1), original_amount: String(i + 1) })),
];

/** The place of each row in its file, by description. */
const positions = (services: ReturnType<typeof setup>['services']): Record<string, unknown> =>
  Object.fromEntries(
    picked(services, ['bank_description', 'statement_position']).map((t) => [
      String(t.bank_description),
      t.statement_position,
    ]),
  );

describe('TransactionService.importStatement: the order of a statement', () => {
  it('the rows of an oldest-first file get the statement_position of their row number', () => {
    const { services, mono, black } = setup();
    importInto(services, mono.id, black.id, dated('2026-03-01', '2026-03-02', '2026-03-03'), {
      row_order: 'oldest-first',
    });
    expect(positions(services)).toEqual({ '1': 1, '2': 2, '3': 3 });
  });

  it('the rows of a newest-first file are counted from the last row', () => {
    const { services, mono, black } = setup();
    importInto(services, mono.id, black.id, dated('2026-03-03', '2026-03-02', '2026-03-01'), {
      row_order: 'newest-first',
    });
    expect(positions(services)).toEqual({ '1': 3, '2': 2, '3': 1 });
  });

  it('with the order auto, a file whose first date is before its last is read oldest first, and one whose first date is after its last newest first', () => {
    const { services, mono, black } = setup();
    importInto(services, mono.id, black.id, dated('2026-03-01', '2026-03-02', '2026-03-03'));
    expect(positions(services)).toEqual({ '1': 1, '2': 2, '3': 3 });
    const other = setup();
    importInto(other.services, other.mono.id, other.black.id, dated('2026-03-03', '2026-03-02', '2026-03-01'), {
      row_order: 'auto',
    });
    expect(positions(other.services)).toEqual({ '1': 3, '2': 2, '3': 1 });
  });

  it('with the order auto, a file whose first and last dates are equal is read newest first', () => {
    const { services, mono, black } = setup();
    importInto(services, mono.id, black.id, dated('2026-03-05', '2026-03-05', '2026-03-05'));
    expect(positions(services)).toEqual({ '1': 3, '2': 2, '3': 1 });
  });

  it('the positions follow the row numbers of the file across the steps that took the rows', () => {
    const { services, mono, black } = setup();
    const file = dated('2026-03-01', '2026-03-02', '2026-03-03');
    importSteps(
      services,
      mono.id,
      black.id,
      [
        { ...stepOf([file[0], file[1], file[3]], 'Out'), positions: [1, 3] },
        { ...stepOf([file[0], file[2]], 'In'), positions: [2] },
      ],
      { row_order: 'oldest-first' },
    );
    expect(positions(services)).toEqual({ '1': 1, '2': 2, '3': 3 });
  });

  it('a row of a later import keeps the statement_position of the file that created it', () => {
    const { services, mono, black } = setup();
    const withId = (date: string, id: string) => row({ date, bank_description: id, bank_transaction_id: id });
    importInto(services, mono.id, black.id, [HEADER, withId('2026-03-01', 'T1'), withId('2026-03-02', 'T2')], {
      row_order: 'oldest-first',
    });
    const again = importInto(
      services,
      mono.id,
      black.id,
      [HEADER, withId('2026-03-02', 'T2'), withId('2026-03-01', 'T1'), withId('2026-03-03', 'T3')],
      { row_order: 'oldest-first' },
    );
    expect([again.imported, again.duplicates]).toEqual([1, 2]);
    expect(positions(services)).toEqual({ T1: 1, T2: 2, T3: 3 });
  });

  it('a row of an own file has no statement_position and no utc_datetime', () => {
    const { services } = setup();
    services.transactions.import([
      ['date', 'time', 'institution', 'account', 'account_number', 'original_amount', 'original_currency'],
      ['2026-03-01', '10:00', 'Monobank', 'Black', '26201234', '5', 'EUR'],
    ]);
    expect(picked(services, ['time', 'statement_position', 'utc_datetime'])).toEqual([
      { time: '10:00:00', statement_position: null, utc_datetime: null },
    ]);
  });

  it('a row order that is not auto, oldest-first, or newest-first fails the import on row_order and stores nothing', () => {
    const { services, mono, black } = setup();
    const result = services.transactions.importStatement([stepOf(dated('2026-03-01'))], {
      institution_id: mono.id,
      account_id: black.id,
      file_name: 'statement.csv',
      row_order: 'sideways' as StatementImportOptions['row_order'],
    });
    expect(result).toEqual({ ok: false, issues: [{ field: 'row_order', message: 'Row order is not recognized' }] });
    expect(services.transactions.list().total).toBe(0);
    expect(services.statementImports.list().total).toBe(0);
  });
});
