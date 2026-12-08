import { describe, it, expect } from 'vitest';
import { newRateService, days } from './helpers';

const HEADER = ['date', 'from_currency', 'to_currency', 'rate'];

describe('RateService.import passed formats', () => {
  it('import with dateFormat parses dates in that format and stores them as YYYY-MM-DD', () => {
    const service = newRateService();
    const res = service.import([HEADER, ['10.03.2026', 'USD', 'UAH', '41.5']], { dateFormat: 'DD.MM.YYYY' });
    expect(res).toMatchObject({ imported: 1, failed: 0, dateFormat: 'DD.MM.YYYY' });
    expect(service.list().items.map((r) => r.date)).toEqual(['2026-03-10']);
  });

  it('import with numberFormat parses numbers in that format', () => {
    const service = newRateService();
    const numberFormat = { decimal: ',', group: ' ' } as const;
    const res = service.import([HEADER, ['2026-03-10', 'USD', 'UAH', '1 234,5']], { numberFormat });
    expect(res).toMatchObject({ imported: 1, failed: 0, numberFormat });
    expect(service.list().items.map((r) => r.rate)).toEqual([1234.5]);
  });

  it('import with dateFormat still guesses the number format', () => {
    const service = newRateService();
    const res = service.import(
      [HEADER, ['10.03.2026', 'USD', 'UAH', '1 234,5'], ['11.03.2026', 'USD', 'UAH', '41,25']],
      { dateFormat: 'DD.MM.YYYY' },
    );
    expect(res).toMatchObject({ imported: 2, failed: 0, numberFormat: { decimal: ',', group: ' ' } });
    expect(service.list().items.map((r) => r.rate)).toEqual([41.25, 1234.5]);
  });

  it('import without options returns the default formats for an ISO file', () => {
    const service = newRateService();
    const res = service.import([HEADER, ['2026-03-10', 'USD', 'UAH', '41.5'], ['2026-03-11', 'USD', 'UAH', '42']]);
    expect(res).toMatchObject({
      imported: 2,
      failed: 0,
      dateFormat: 'YYYY-MM-DD',
      numberFormat: { decimal: '.', group: '' },
    });
  });
});

/** Imports a rates file whose date column holds `dates` and returns the date format it was read with. */
function guessedDateFormat(dates: string[]): string {
  return newRateService().import([HEADER, ...dates.map((date) => [date, 'USD', 'UAH', '41.5'])]).dateFormat;
}

describe('RateService.import guessed date format', () => {
  it('should guess M/D/YYYY format', () => {
    expect(guessedDateFormat(['3/23/2022'])).toBe('M/D/YYYY');
  });

  it('should guess MM/DD/YYYY format', () => {
    expect(guessedDateFormat(['12/31/2023', '01/05/2024'])).toBe('MM/DD/YYYY');
  });

  it('should guess DD/MM/YYYY format', () => {
    expect(guessedDateFormat(['31/12/2023', '05/01/2024'])).toBe('DD/MM/YYYY');
  });

  it('should guess YYYY-MM-DD format', () => {
    expect(guessedDateFormat(['2023-12-31', '2024-01-05'])).toBe('YYYY-MM-DD');
  });

  it('should guess DD.MM.YYYY format', () => {
    expect(guessedDateFormat(['31.12.2023', '05.01.2024'])).toBe('DD.MM.YYYY');
  });

  it('should guess DD-MM-YYYY format', () => {
    expect(guessedDateFormat(['31-12-2023', '05-01-2024'])).toBe('DD-MM-YYYY');
  });

  it('should guess MMMM D, YYYY format', () => {
    expect(guessedDateFormat(['December 31, 2023', 'January 5, 2024'])).toBe('MMMM D, YYYY');
  });

  it('should guess D MMMM YYYY format', () => {
    expect(guessedDateFormat(['10 December 2023', '5 January 2024'])).toBe('D MMMM YYYY');
  });

  it('should guess MMM D, YYYY format', () => {
    expect(guessedDateFormat(['Dec 31, 2023', 'Jan 5, 2024'])).toBe('MMM D, YYYY');
  });

  it('should guess D MMM YYYY format', () => {
    expect(guessedDateFormat(['10 Dec 2023', '5 Jan 2024'])).toBe('D MMM YYYY');
  });

  it('should guess DD MMM YYYY format', () => {
    expect(guessedDateFormat(['02 Feb 2024', '12 Feb 2024', '05 Mar 2024'])).toBe('DD MMM YYYY');
  });

  it('should guess DD MMMM YYYY format', () => {
    expect(guessedDateFormat(['02 February 2024', '12 February 2024', '05 March 2024'])).toBe('DD MMMM YYYY');
  });

  it('should guess MMMM DD, YYYY format', () => {
    expect(guessedDateFormat(['February 02, 2024', 'February 12, 2024', 'March 05, 2024'])).toBe('MMMM DD, YYYY');
  });

  it('should guess MMM DD, YYYY format', () => {
    expect(guessedDateFormat(['Feb 02, 2024', 'Feb 12, 2024', 'Mar 05, 2024'])).toBe('MMM DD, YYYY');
  });

  it('reads May, the same in both forms, next to short month names', () => {
    const service = newRateService();
    const res = service.import([
      HEADER,
      ['12 May 2024', 'USD', 'UAH', '41.5'],
      ['5 May 2024', 'USD', 'UAH', '41.6'],
      ['1 Mar 2024', 'USD', 'UAH', '41.7'],
    ]);
    expect(res).toMatchObject({ imported: 3, failed: 0, dateFormat: 'D MMM YYYY' });
    expect(service.list().items.map((r) => r.date)).toEqual(['2024-05-12', '2024-05-05', '2024-03-01']);
  });

  it('a column mixing long and short month names is read in the form most of its dates have', () => {
    const service = newRateService();
    const res = service.import([
      HEADER,
      ['12 Feb 2024', 'USD', 'UAH', '41.5'],
      ['1 Mar 2024', 'USD', 'UAH', '41.6'],
      ['5 April 2024', 'USD', 'UAH', '41.7'],
      ['7 May 2024', 'USD', 'UAH', '41.8'],
    ]);
    expect(res).toMatchObject({ imported: 3, failed: 1, dateFormat: 'D MMM YYYY' });
    expect(res.failedRows.slice(1)).toEqual([
      ['5 April 2024', 'USD', 'UAH', '41.7', 'Invalid date: 5 April 2024. Cannot recognize the date format'],
    ]);
  });

  it('a short month name with a dot is not read, and the other dates keep their format', () => {
    const service = newRateService();
    const res = service.import([
      HEADER,
      ['12 Feb 2024', 'USD', 'UAH', '41.5'],
      ['1 Mar 2024', 'USD', 'UAH', '41.6'],
      ['5 Apr. 2024', 'USD', 'UAH', '41.7'],
    ]);
    expect(res).toMatchObject({ imported: 2, failed: 1, dateFormat: 'D MMM YYYY' });
    expect(res.failedRows.slice(1)).toEqual([
      ['5 Apr. 2024', 'USD', 'UAH', '41.7', 'Invalid date: 5 Apr. 2024. Cannot recognize the date format'],
    ]);
  });

  it('should guess YYYY-MM-DDTHH:mm:ss format', () => {
    expect(guessedDateFormat(['2023-12-31T23:59:59', '2024-01-05T10:00:00'])).toBe('YYYY-MM-DDTHH:mm:ss');
  });

  it('should guess YYYY-MM-DD HH:mm:ss format', () => {
    expect(guessedDateFormat(['2023-12-31 23:59:59', '2024-01-05 10:00:00'])).toBe('YYYY-MM-DD HH:mm:ss');
  });

  it('should guess D/M/YYYY format', () => {
    expect(guessedDateFormat(['5/1/2024', '1/2/2024'])).toBe('D/M/YYYY');
  });

  it('should guess M/D/YYYY format for multiple dates', () => {
    expect(
      guessedDateFormat([
        '12/19/2025',
        '12/19/2025',
        '12/18/2025',
        '12/17/2025',
        '12/16/2025',
        '12/1/2025',
        '1/14/2025',
      ]),
    ).toBe('M/D/YYYY');
  });

  it('should guess DD/MM/YYYY format for multiple dates', () => {
    expect(guessedDateFormat(['01/12/2023', '15/03/2024', '30/11/2024'])).toBe('DD/MM/YYYY');
  });

  it('should guess D/M/YYYY format for single-digit days/months', () => {
    expect(guessedDateFormat(['1/2/2023', '3/4/2023', '5/6/2023'])).toBe('D/M/YYYY');
  });

  it('should guess M/D/YY format', () => {
    expect(guessedDateFormat(['1/5/23', '2/15/23', '12/25/23'])).toBe('M/D/YY');
  });

  it('should guess YYYY-M-D format with dots', () => {
    expect(guessedDateFormat(['2023.1.5', '2023.2.15', '2023.12.25'])).toBe('YYYY.M.D');
  });

  it('should guess YY-MM-DD format', () => {
    expect(guessedDateFormat(['23-01-05', '23-02-15', '23-12-25'])).toBe('YY-MM-DD');
  });

  it('should return the default format for invalid dates', () => {
    expect(guessedDateFormat(['2023/15/01', '2023/32/01'])).toBe('YYYY-MM-DD');
  });

  it('More popular format wins (first in the list): DD/MM/YYYY over MM/DD/YYYY', () => {
    expect(guessedDateFormat(['01/01/2020', '01/01/2026'])).toBe('DD/MM/YYYY');
  });

  it('More popular format wins (first in the list): D/M/YYYY over M/D/YYYY', () => {
    expect(guessedDateFormat(['1/5/2024', '2/1/2024'])).toBe('D/M/YYYY');
  });

  it('Chronological order wins over popularity', () => {
    expect(guessedDateFormat(['01/09/2020', '02/02/2020', '06/03/2020'])).toBe('MM/DD/YYYY');
  });

  it('Reasonable year range <=5 wins: DD/MM/YY', () => {
    expect(guessedDateFormat(['01/09/19', '02/02/18', '20/03/18', '06/03/19', '06/03/19'])).toBe('DD/MM/YY');
  });

  it('Reasonable year range <=5 wins: YY/MM/DD', () => {
    expect(guessedDateFormat(['19/09/01', '18/02/02', '18/03/20', '19/03/06', '19/03/06'])).toBe('YY/MM/DD');
  });

  it('Reasonable year >= 2020 wins: DD/MM/YY', () => {
    expect(
      guessedDateFormat(['01/09/21', '02/02/22', '20/03/20', '06/03/23', '06/03/24', '06/03/25', '06/03/26']),
    ).toBe('DD/MM/YY');
  });

  it('Reasonable year >= 2020 wins: YY/MM/DD', () => {
    expect(
      guessedDateFormat(['21/09/01', '22/02/02', '20/03/20', '23/03/06', '24/03/06', '25/03/06', '26/03/06']),
    ).toBe('YY/MM/DD');
  });

  it('prefers the format without future dates when both are in order', () => {
    const today = () => new Date(2026, 9, 13, 12);
    const file = [HEADER, ...['03/11/2026', '10/12/2026'].map((date) => [date, 'USD', 'UAH', '41.5'])];
    expect(newRateService(today).import(file).dateFormat).toBe('MM/DD/YYYY');
  });

  it('prefers the format with dates in order over the one without future dates', () => {
    const today = () => new Date(2026, 9, 13, 12);
    const dates = ['05/11/2026', '09/11/2026', '02/12/2026'];
    const file = [HEADER, ...dates.map((date) => [date, 'USD', 'UAH', '41.5'])];
    expect(newRateService(today).import(file).dateFormat).toBe('DD/MM/YYYY');
  });

  it('import guesses the date format from the first and last 500 unique dates', () => {
    // 1000 dates split around 2000 unreadable values: the whole file is readable for less than half, the sample fully
    const dates = days('2021-01-01', '2023-09-27').map((iso) => iso.split('-').reverse().join('.'));
    const junk = Array.from({ length: 2000 }, (_, i) => `n/a ${i}`);
    expect(dates).toHaveLength(1000);
    expect(guessedDateFormat([...dates.slice(0, 500), ...junk, ...dates.slice(500)])).toBe('DD.MM.YYYY');
  });
});

/** Imports a rates file whose rate column holds `rates`; returns the number format and the stored rates by date. */
function guessedNumbers(rates: string[]) {
  const service = newRateService();
  const dates = days('2026-01-01', '2026-03-14');
  const res = service.import([HEADER, ...rates.map((rate, i) => [dates[i], 'USD', 'UAH', rate])]);
  const stored = service.list({ sortBy: 'date', sortOrder: 'asc' }).items.map((r) => r.rate);
  return { numberFormat: res.numberFormat, stored };
}

describe('RateService.import guessed number format', () => {
  it('import guesses the number format with a space group, including no-break spaces', () => {
    expect(guessedNumbers(['1 234,5', '12\u00A0345,25', '7\u202F000,1', '41,5'])).toEqual({
      numberFormat: { decimal: ',', group: ' ' },
      stored: [1234.5, 12345.25, 7000.1, 41.5],
    });
  });

  it('import guesses the number format with a comma group for 1,234', () => {
    expect(guessedNumbers(['1,234', '5,678'])).toEqual({
      numberFormat: { decimal: '.', group: ',' },
      stored: [1234, 5678],
    });
  });

  it('reads a number without a thousands separator in a file whose other numbers have one', () => {
    expect(guessedNumbers(['1 234,5', '25000', '2 345,25', '1500,5'])).toEqual({
      numberFormat: { decimal: ',', group: ' ' },
      stored: [1234.5, 25000, 2345.25, 1500.5],
    });
    expect(guessedNumbers(['1,234.5', '25000', '2,345.25'])).toEqual({
      numberFormat: { decimal: '.', group: ',' },
      stored: [1234.5, 25000, 2345.25],
    });
  });

  it('import guesses the number format with a dot decimal for 1.234', () => {
    expect(guessedNumbers(['1.234', '5.678'])).toEqual({
      numberFormat: { decimal: '.', group: '' },
      stored: [1.234, 5.678],
    });
  });
});

describe('RateService.import unrecognized values', () => {
  it('import accepts a YYYY-MM-DD date whatever the date format', () => {
    const service = newRateService();
    const res = service.import([
      HEADER,
      ['10.03.2026', 'USD', 'UAH', '41.5'],
      ['11.03.2026', 'USD', 'UAH', '41.6'],
      ['2026-03-12', 'USD', 'UAH', '41.7'],
    ]);
    expect(res).toMatchObject({ imported: 3, failed: 0, dateFormat: 'DD.MM.YYYY' });
    expect(service.list().items.map((r) => r.date)).toEqual(['2026-03-12', '2026-03-11', '2026-03-10']);
  });

  it('import rejects a date outside the guessed format with "Cannot recognize the date format"', () => {
    const service = newRateService();
    const res = service.import([
      HEADER,
      ['10.03.2026', 'USD', 'UAH', '41.5'],
      ['11.03.2026', 'USD', 'UAH', '41.6'],
      ['32.03.2026', 'USD', 'UAH', '41.7'],
    ]);
    expect(res).toMatchObject({ imported: 2, failed: 1, dateFormat: 'DD.MM.YYYY' });
    expect(res.failedRows).toEqual([
      [...HEADER, 'Error'],
      ['32.03.2026', 'USD', 'UAH', '41.7', 'Invalid date: 32.03.2026. Cannot recognize the date format'],
    ]);
  });

  it('import rejects every date with "Cannot recognize the date format" when no format covers more than half of them', () => {
    const service = newRateService();
    const res = service.import([
      HEADER,
      ['10.03.2026', 'USD', 'UAH', '41.5'],
      ['n/a', 'USD', 'UAH', '41.6'],
      ['soon', 'USD', 'UAH', '41.7'],
    ]);
    expect(res).toMatchObject({ imported: 0, failed: 3, dateFormat: 'YYYY-MM-DD' });
    expect(res.failedRows.slice(1).map((row) => row[4])).toEqual([
      'Invalid date: 10.03.2026. Cannot recognize the date format',
      'Invalid date: n/a. Cannot recognize the date format',
      'Invalid date: soon. Cannot recognize the date format',
    ]);
  });

  it('import rejects a number outside the format with "Cannot recognize the number format"', () => {
    const service = newRateService();
    const res = service.import([
      HEADER,
      ['2026-03-10', 'USD', 'UAH', '41.5'],
      ['2026-03-11', 'USD', 'UAH', '41.6'],
      ['2026-03-12', 'USD', 'UAH', '1.2.3'],
    ]);
    expect(res).toMatchObject({ imported: 2, failed: 1, numberFormat: { decimal: '.', group: '' } });
    expect(res.failedRows).toEqual([
      [...HEADER, 'Error'],
      ['2026-03-12', 'USD', 'UAH', '1.2.3', 'Invalid rate: 1.2.3. Cannot recognize the number format'],
    ]);
  });

  it('import rejects a zero rate with the positive-number message', () => {
    const service = newRateService();
    const res = service.import([
      HEADER,
      ['2026-03-10', 'USD', 'UAH', '1 234,5'],
      ['2026-03-11', 'USD', 'UAH', '41,6'],
      ['2026-03-12', 'USD', 'UAH', '0,0'],
    ]);
    expect(res).toMatchObject({ imported: 2, failed: 1, numberFormat: { decimal: ',', group: ' ' } });
    expect(res.failedRows[1]).toEqual(['2026-03-12', 'USD', 'UAH', '0,0', 'Rate must be greater than 0']);
  });
});

describe('RateService.import columns', () => {
  it('import with columns guesses the date format from the column mapped to date', () => {
    const service = newRateService();
    const res = service.import(
      [
        ['Дата', 'from_currency', 'to_currency', 'Курс'],
        ['10.03.2026', 'USD', 'UAH', '41,5'],
        ['11.03.2026', 'USD', 'UAH', '41,6'],
      ],
      { columns: { Дата: 'date', from_currency: 'from_currency', to_currency: 'to_currency', Курс: 'rate' } },
    );
    expect(res).toMatchObject({
      imported: 2,
      failed: 0,
      dateFormat: 'DD.MM.YYYY',
      numberFormat: { decimal: ',', group: '' },
    });
  });
});

describe('RateService.seed formats', () => {
  it('seed rejects a non-ISO date instead of guessing its format', () => {
    const service = newRateService();
    const res = service.seed([HEADER, ['10.03.2026', 'USD', 'UAH', '41.5'], ['11.03.2026', 'USD', 'UAH', '41.6']]);
    expect(res).toMatchObject({ imported: 0, failed: 2, dateFormat: 'YYYY-MM-DD' });
  });
});

/** Imports three valid rates plus one row whose rate is `rate`; returns the error reason of that row. */
function negativeRateError(rate: string) {
  const res = newRateService().import([
    HEADER,
    ['2026-03-10', 'USD', 'UAH', '41.5'],
    ['2026-03-11', 'USD', 'UAH', '41.6'],
    ['2026-03-12', 'USD', 'UAH', '41.7'],
    ['2026-03-13', 'USD', 'UAH', rate],
  ]);
  expect(res).toMatchObject({ imported: 3, failed: 1 });
  return res.failedRows[1][4];
}

describe('RateService.import negative numbers', () => {
  it('import reads a hyphen-minus "-" as negative and rejects it as not positive', () => {
    expect(negativeRateError('-41.8')).toBe('Rate must be greater than 0');
  });

  it('import reads a minus sign "\u2212" as negative and rejects it as not positive', () => {
    expect(negativeRateError('\u221241.8')).toBe('Rate must be greater than 0');
  });

  it('import guesses the number format when some values are negative', () => {
    expect(guessedNumbers(['-1 234,5', '\u221241,5', '12,5'])).toEqual({
      numberFormat: { decimal: ',', group: ' ' },
      stored: [12.5],
    });
  });

  it.each([
    ['an en dash', '\u201341.8'],
    ['an em dash', '\u201441.8'],
    ['a hyphen', '\u201041.8'],
    ['a non-breaking hyphen', '\u201141.8'],
    ['a small hyphen-minus', '\uFE6341.8'],
    ['a fullwidth hyphen-minus', '\uFF0D41.8'],
    ['a trailing minus', '41.8-'],
    ['accounting parentheses', '(41.8)'],
    ['a minus after a space', '- 41.8'],
  ])('import rejects a number with %s: "%s"', (_, value) => {
    expect(negativeRateError(value)).toBe(`Invalid rate: ${value}. Cannot recognize the number format`);
  });
});

describe('RateService.import dates with a time', () => {
  /** Imports a rates file with these dates and returns the result and the stored dates, oldest first. */
  function imported(dates: string[], options: { dateFormat?: string } = {}) {
    const service = newRateService();
    const res = service.import([HEADER, ...dates.map((date) => [date, 'USD', 'UAH', '41.5'])], options);
    const stored = service
      .list()
      .items.map((r) => r.date)
      .sort();
    return { res, stored };
  }

  it('reads the date of a day-first value with hours and minutes, or with seconds, and drops the time', () => {
    const { res, stored } = imported(['31.12.2025 02:00', '30.09.2025 07:38:10', '01.03.2026 23:59']);
    expect(res).toMatchObject({ imported: 3, failed: 0, dateFormat: 'DD.MM.YYYY' });
    expect(stored).toEqual(['2025-09-30', '2025-12-31', '2026-03-01']);
  });

  it('reads a year-first value with a time written without a T', () => {
    const { res, stored } = imported(['2025-11-24 17:12:35', '2025-11-25 08:01:00']);
    expect(res).toMatchObject({ imported: 2, failed: 0 });
    expect(stored).toEqual(['2025-11-24', '2025-11-25']);
  });

  it('reads a column where some dates have a time and some have none', () => {
    const { res, stored } = imported(['31.12.2025 02:00', '30.12.2025', '29.12.2025 11:15:00', '28.12.2025']);
    expect(res).toMatchObject({ imported: 4, failed: 0, dateFormat: 'DD.MM.YYYY' });
    expect(stored).toEqual(['2025-12-28', '2025-12-29', '2025-12-30', '2025-12-31']);
  });

  it('reads the time forms of other files: 12-hour with AM or PM, a T, a fraction, and a time zone', () => {
    expect(imported(['12/31/2025 2:05 PM', '01/15/2026 11:30 am']).stored).toEqual(['2025-12-31', '2026-01-15']);
    expect(imported(['2025-12-31T02:00:00Z', '2026-01-15T10:00:00.123+02:00']).stored).toEqual([
      '2025-12-31',
      '2026-01-15',
    ]);
    expect(imported(['5 December 2025 14:00', '6 December 2025 09:30']).stored).toEqual(['2025-12-05', '2025-12-06']);
  });

  it('a given date format reads a value with a time, and a year-first value with a time whatever the format', () => {
    const { res, stored } = imported(['31.12.2025 02:00', '2025-11-24 17:12:35'], { dateFormat: 'DD.MM.YYYY' });
    expect(res).toMatchObject({ imported: 2, failed: 0, dateFormat: 'DD.MM.YYYY' });
    expect(stored).toEqual(['2025-11-24', '2025-12-31']);
  });

  it('a wrong date with a time, and text after a date that is not a time, still fail with the whole value named', () => {
    const { res } = imported([
      '31.12.2025 02:00',
      '30.12.2025 02:00',
      '28.12.2025 02:00',
      '32.12.2025 02:00',
      '29.12.2025 noon',
    ]);
    expect(res).toMatchObject({ imported: 3, failed: 2, dateFormat: 'DD.MM.YYYY' });
    expect(res.failedRows.slice(1).map((row) => row[row.length - 1])).toEqual([
      'Invalid date: 32.12.2025 02:00. Cannot recognize the date format',
      'Invalid date: 29.12.2025 noon. Cannot recognize the date format',
    ]);
  });

  it('a date in the future with a time is rejected as a future date', () => {
    const { res } = imported(['31.12.2025 02:00', '30.12.2025 02:00', '30.09.2026 07:38:10']);
    expect(res).toMatchObject({ imported: 2, failed: 1 });
    expect(res.failedRows[1][4]).toContain('future');
    expect(res.failedRows[1][4]).not.toContain('Cannot recognize');
  });
});
