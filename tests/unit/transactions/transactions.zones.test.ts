import { describe, it, expect } from 'vitest';
import { addRate, HEADER, importInto, oneStep, picked, row, setup } from './helpers';

/** A statement header with a time column. */
const TIMED = ['date', 'time', 'original_amount', 'original_currency', 'bank_description'];

describe('TransactionService.importStatement in a time zone', () => {
  it('a row of a statement in Prague keeps the date and the time of the file, and its utc_datetime is the moment in UTC', () => {
    const { services, mono, black } = setup();
    importInto(services, mono.id, black.id, [TIMED, ['2025-07-15', '14:30', '10', 'EUR', 'Coffee']], {
      time_zone: 'Europe/Prague',
    });
    expect(picked(services, ['date', 'time', 'utc_datetime'])).toEqual([
      { date: '2025-07-15', time: '14:30:00', utc_datetime: '2025-07-15T12:30:00Z' },
    ]);
  });

  it('a row just after midnight in Prague stays on its own day, and its year and rate are those of that day', () => {
    const { services, mono, main } = setup();
    addRate(services, '2025-12-31', 'USD', 'EUR', 0.5);
    addRate(services, '2026-01-01', 'USD', 'EUR', 0.9);
    importInto(services, mono.id, main.id, [TIMED, ['2026-01-01', '00:30', '-10', 'USD', 'Taxi']], {
      time_zone: 'Europe/Prague',
    });
    expect(picked(services, ['date', 'time', 'utc_datetime'])).toEqual([
      { date: '2026-01-01', time: '00:30:00', utc_datetime: '2025-12-31T23:30:00Z' },
    ]);
    expect(services.transactions.list({ currency: 'EUR' }).items.map((item) => item.amount)).toEqual([-9]);
    expect(services.years.list().map((period) => period.year)).toEqual([2026]);
  });

  it('a time read from the date cell is moved as a time of its own column', () => {
    const { services, mono, black } = setup();
    const file = [HEADER, row({ date: '2026-01-01 00:30' })];
    importInto(services, mono.id, black.id, file, { time_zone: 'Europe/Prague' });
    expect(picked(services, ['date', 'time', 'utc_datetime'])).toEqual([
      { date: '2026-01-01', time: '00:30:00', utc_datetime: '2025-12-31T23:30:00Z' },
    ]);
  });

  it('a row without a time has no time and no utc_datetime', () => {
    const { services, mono, black } = setup();
    importInto(services, mono.id, black.id, [HEADER, row({ date: '2026-01-01' })], { time_zone: 'Europe/Prague' });
    expect(picked(services, ['date', 'time', 'utc_datetime'])).toEqual([
      { date: '2026-01-01', time: null, utc_datetime: null },
    ]);
  });

  it('a row of a statement in UTC has the utc_datetime of its date and time', () => {
    const { services, mono, black } = setup();
    importInto(services, mono.id, black.id, [TIMED, ['2026-01-01', '00:30', '10', 'EUR', 'Taxi']]);
    expect(picked(services, ['date', 'time', 'utc_datetime'])).toEqual([
      { date: '2026-01-01', time: '00:30:00', utc_datetime: '2026-01-01T00:30:00Z' },
    ]);
  });

  it('a zone the catalog does not have fails the import on time_zone and stores nothing', () => {
    const { services, mono, black } = setup();
    const result = services.transactions.importStatement(
      oneStep([TIMED, ['2026-01-01', '00:30', '10', 'EUR', 'Taxi']]),
      {
        institution_id: mono.id,
        account_id: black.id,
        file_name: 'statement.csv',
        time_zone: 'Europe/Atlantis',
      },
    );
    expect(result).toEqual({ ok: false, issues: [{ field: 'time_zone', message: 'Time zone is not recognized' }] });
    expect(services.transactions.list().total).toBe(0);
    expect(services.statementImports.list().total).toBe(0);
  });

  it('the period covers the dates of the file: a row on the first day of the period is taken', () => {
    const { services, mono, black } = setup();
    const period = { from: '2026-01-01', to: '2026-01-31' };
    const result = importInto(services, mono.id, black.id, [TIMED, ['2026-01-01', '00:30', '10', 'EUR', 'Taxi']], {
      time_zone: 'Europe/Prague',
      period,
    });
    expect(picked(services, ['date'])).toEqual([{ date: '2026-01-01' }]);
    const [statement] = services.statementImports.get(result.statement_import_id!)!.statements;
    expect([statement.period_from, statement.period_to]).toEqual([period.from, period.to]);
    expect(services.statementImports.updatePeriod(statement.id, { from: '2026-01-01', to: '2026-01-02' }).ok).toBe(
      true,
    );
  });

  it('a row with a bank_transaction_id imported again with another zone is a duplicate and keeps its utc_datetime', () => {
    const { services, mono, black } = setup();
    const file = [
      [...TIMED, 'bank_transaction_id'],
      ['2026-01-01', '00:30', '10', 'EUR', 'Taxi', 'T1'],
    ];
    importInto(services, mono.id, black.id, file);
    const again = importInto(services, mono.id, black.id, file, { time_zone: 'Europe/Prague' });
    expect([again.imported, again.duplicates, again.updated, again.changed]).toEqual([0, 1, 0, 0]);
    expect(picked(services, ['date', 'time', 'utc_datetime'])).toEqual([
      { date: '2026-01-01', time: '00:30:00', utc_datetime: '2026-01-01T00:30:00Z' },
    ]);
  });
});
