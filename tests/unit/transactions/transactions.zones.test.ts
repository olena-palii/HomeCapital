import { describe, it, expect } from 'vitest';
import { addRate, HEADER, importInto, oneStep, picked, row, setup } from './helpers';

/** A statement header with a time column. */
const TIMED = ['date', 'time', 'original_amount', 'original_currency', 'bank_description'];

describe('TransactionService.importStatement in a time zone', () => {
  it('a row of a statement in Prague is stored in UTC, with the date and the time of the file as bank_date and bank_time', () => {
    const { services, mono, black } = setup();
    importInto(services, mono.id, black.id, [TIMED, ['2025-07-15', '14:30', '10', 'EUR', 'Coffee']], {
      time_zone: 'Europe/Prague',
    });
    expect(picked(services, ['date', 'time', 'bank_date', 'bank_time'])).toEqual([
      { date: '2025-07-15', time: '12:30:00', bank_date: '2025-07-15', bank_time: '14:30:00' },
    ]);
  });

  it('a row just after midnight is stored on the day before, and its bank_date is the day of the file', () => {
    const { services, mono, black } = setup();
    importInto(services, mono.id, black.id, [TIMED, ['2026-01-01', '00:30', '10', 'EUR', 'Taxi']], {
      time_zone: 'Europe/Prague',
    });
    expect(picked(services, ['date', 'time', 'bank_date', 'bank_time'])).toEqual([
      { date: '2025-12-31', time: '23:30:00', bank_date: '2026-01-01', bank_time: '00:30:00' },
    ]);
  });

  it('a time read from the date cell is moved as a time of its own column', () => {
    const { services, mono, black } = setup();
    const file = [HEADER, row({ date: '2026-01-01 00:30' })];
    importInto(services, mono.id, black.id, file, { time_zone: 'Europe/Prague' });
    expect(picked(services, ['date', 'time', 'bank_date', 'bank_time'])).toEqual([
      { date: '2025-12-31', time: '23:30:00', bank_date: '2026-01-01', bank_time: '00:30:00' },
    ]);
  });

  it('a row without a time keeps its date, and has no time and no bank_time', () => {
    const { services, mono, black } = setup();
    importInto(services, mono.id, black.id, [HEADER, row({ date: '2026-01-01' })], { time_zone: 'Europe/Prague' });
    expect(picked(services, ['date', 'time', 'bank_date', 'bank_time'])).toEqual([
      { date: '2026-01-01', time: null, bank_date: '2026-01-01', bank_time: null },
    ]);
  });

  it('a statement without a zone is read as UTC: date and time are those of the file', () => {
    const { services, mono, black } = setup();
    importInto(services, mono.id, black.id, [TIMED, ['2026-01-01', '00:30', '10', 'EUR', 'Taxi']]);
    expect(picked(services, ['date', 'time', 'bank_date', 'bank_time'])).toEqual([
      { date: '2026-01-01', time: '00:30:00', bank_date: '2026-01-01', bank_time: '00:30:00' },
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

  it('the period covers the dates of the file: a row stored on the day before the period is taken', () => {
    const { services, mono, black } = setup();
    const period = { from: '2026-01-01', to: '2026-01-31' };
    const result = importInto(services, mono.id, black.id, [TIMED, ['2026-01-01', '00:30', '10', 'EUR', 'Taxi']], {
      time_zone: 'Europe/Prague',
      period,
    });
    expect(picked(services, ['date', 'bank_date'])).toEqual([{ date: '2025-12-31', bank_date: '2026-01-01' }]);
    const [statement] = services.statementImports.get(result.statement_import_id!)!.statements;
    expect([statement.period_from, statement.period_to]).toEqual([period.from, period.to]);
    expect(services.statementImports.updatePeriod(statement.id, { from: '2026-01-01', to: '2026-01-02' }).ok).toBe(
      true,
    );
  });

  it('a row with a bank_transaction_id imported again with another zone is a changed transaction, with its new date and time', () => {
    const { services, mono, black } = setup();
    const file = [
      [...TIMED, 'bank_transaction_id'],
      ['2026-01-01', '00:30', '10', 'EUR', 'Taxi', 'T1'],
    ];
    importInto(services, mono.id, black.id, file);
    const again = importInto(services, mono.id, black.id, file, { time_zone: 'Europe/Prague' });
    expect([again.imported, again.duplicates, again.updated, again.changed]).toEqual([0, 0, 0, 1]);
    expect(picked(services, ['date', 'time', 'bank_date', 'bank_time'])).toEqual([
      { date: '2025-12-31', time: '23:30:00', bank_date: '2026-01-01', bank_time: '00:30:00' },
    ]);
  });

  it('the year and the rate of a transaction are those of its UTC date', () => {
    const { services, mono, main } = setup();
    addRate(services, '2025-12-31', 'USD', 'EUR', 0.5);
    addRate(services, '2026-01-01', 'USD', 'EUR', 0.9);
    importInto(services, mono.id, main.id, [TIMED, ['2026-01-01', '00:30', '-10', 'USD', 'Taxi']], {
      time_zone: 'Europe/Prague',
    });
    expect(services.transactions.list({ currency: 'EUR' }).items.map((item) => item.amount)).toEqual([-5]);
    expect(services.years.list().map((period) => period.year)).toEqual([2025]);
  });
});
