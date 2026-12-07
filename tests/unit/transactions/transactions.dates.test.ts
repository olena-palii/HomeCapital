import { describe, it, expect } from 'vitest';
import { HEADER, oneStep, row, setup, stepOf } from './helpers';

describe('TransactionService.statementDates', () => {
  it('gives the date format of the file and its earliest and latest dates', () => {
    const { services } = setup();
    const file = [HEADER, row({ date: '15.03.2026' }), row({ date: '01.03.2026 10:00' }), row({ date: '20.02.2026' })];
    expect(services.transactions.statementDates(oneStep(file))).toEqual({
      dateFormat: 'DD.MM.YYYY',
      from: '2026-02-20',
      to: '2026-03-15',
    });
  });

  it('uses a given format as is, and reads the date column the mapping names', () => {
    const { services } = setup();
    const file = [
      ['When', 'Sum'],
      ['03/04/2026', '1'],
      ['03/05/2026', '2'],
    ];
    const columns = { When: 'date', Sum: 'original_amount' };
    expect(services.transactions.statementDates(oneStep(file, columns), { dateFormat: 'DD/MM/YYYY' })).toEqual({
      dateFormat: 'DD/MM/YYYY',
      from: '2026-04-03',
      to: '2026-05-03',
    });
  });

  it('gives null for a file without a date that reads, and writes nothing', () => {
    const { services } = setup();
    expect(services.transactions.statementDates(oneStep([HEADER, row({ date: 'soon' })]))).toBeNull();
    expect(services.transactions.statementDates(oneStep([['Sum'], ['1']]))).toBeNull();
    expect(services.transactions.list().total).toBe(0);
  });

  it('statementDates gives the earliest and the latest date over all steps', () => {
    const { services } = setup();
    expect(
      services.transactions.statementDates([
        stepOf([HEADER, row({ date: '2026-03-05' }), row({ date: '2026-03-01' })], 'Money out'),
        stepOf(
          [
            ['When', 'Sum'],
            ['2026-02-20', '1'],
          ],
          'Money in',
          { When: 'date', Sum: 'original_amount' },
        ),
        stepOf([HEADER, row({ date: '2026-03-09' })], 'Notes', { original_amount: 'original_amount' }),
      ]),
    ).toEqual({ dateFormat: 'YYYY-MM-DD', from: '2026-02-20', to: '2026-03-05' });
  });

  it('statementDates answers the dates of the file', () => {
    const { services } = setup();
    const file = [HEADER, row({ date: '2026-01-01 00:30' }), row({ date: '2026-01-31 23:30' })];
    expect(services.transactions.statementDates(oneStep(file))).toEqual({
      dateFormat: 'YYYY-MM-DD',
      from: '2026-01-01',
      to: '2026-01-31',
    });
  });
});
