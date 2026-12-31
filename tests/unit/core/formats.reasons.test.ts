import { describe, it, expect } from 'vitest';
import { guessDateFormat, guessNumberFormat, readNumber, NUMBER_FORMATS } from '@services/core/formats';

const TODAY = '2026-12-20';

describe('formats reasons', () => {
  it('a date format that reads the values as written wins over one that reads them only without their times', () => {
    expect(guessDateFormat(['2025-01-05 10:00:00', '2025-01-06 11:30:00'], TODAY)).toBe('YYYY-MM-DD HH:mm:ss');
  });

  it('a date format must read more than half of the values, or the default is used', () => {
    expect(guessDateFormat(['05.12.2023', 'x', 'y'], TODAY)).toBe('YYYY-MM-DD');
  });

  it('dates in order outweigh popularity: a later format that reads the dates in order wins', () => {
    expect(guessDateFormat(['01/02/2025', '02/01/2025', '03/01/2025'], TODAY)).toBe('MM/DD/YYYY');
  });

  it('number formats that read as many values tie, and the earlier one in NUMBER_FORMATS wins', () => {
    expect(guessNumberFormat(['1,234'])).toBe(NUMBER_FORMATS[1]);
  });

  it('a number may start with the minus sign U+2212, and a space group also matches no-break spaces', () => {
    expect(readNumber('\u22121234.5', NUMBER_FORMATS[0])).toBe(-1234.5);
    expect(readNumber('1\u00A0234,5', NUMBER_FORMATS[3])).toBe(1234.5);
    expect(readNumber('1\u202F234,5', NUMBER_FORMATS[3])).toBe(1234.5);
  });

  it('a number may end with an exponent, which a file writes for a tiny number', () => {
    expect(readNumber('-4.2E-7', NUMBER_FORMATS[0])).toBe(-4.2e-7);
    expect(readNumber('1,5e+3', NUMBER_FORMATS[2])).toBe(1500);
    expect(readNumber('5E', NUMBER_FORMATS[0])).toBe(undefined);
    expect(readNumber('E5', NUMBER_FORMATS[0])).toBe(undefined);
    expect(readNumber('12E4-7', NUMBER_FORMATS[0])).toBe(undefined);
  });

  it('a number with an exponent has no thousands separator', () => {
    expect(readNumber('1.234E-7', NUMBER_FORMATS[0])).toBe(1.234e-7);
    expect(readNumber('1.234E-7', NUMBER_FORMATS[4])).toBe(undefined);
    expect(readNumber('1234E+2', NUMBER_FORMATS[4])).toBe(123400);
  });

  it('numbers with an exponent do not change the format the other numbers of a file are read in', () => {
    expect(guessNumberFormat(['1,23', '1.0E-4'])).toBe(NUMBER_FORMATS[2]);
    expect(guessNumberFormat(['1,23', '1.0E-4', '2.0E-4', '3.0E-4'])).toBe(NUMBER_FORMATS[2]);
    expect(guessNumberFormat(['1.5', '1,234.5', '4.2E-7'])).toBe(NUMBER_FORMATS[1]);
  });

  it('numbers with an exponent decide only when the other numbers fit several formats, or there are none', () => {
    expect(guessNumberFormat(['15', '20', '1,5E-3'])).toBe(NUMBER_FORMATS[2]);
    expect(guessNumberFormat(['1,5E-3'])).toBe(NUMBER_FORMATS[2]);
    expect(guessNumberFormat(['-', '1,5E-3', '2,5E-3'])).toBe(NUMBER_FORMATS[2]);
    expect(guessNumberFormat(['4.2E-7', '15'])).toBe(NUMBER_FORMATS[0]);
  });

  it('grouped digits are groups of exactly 3 after the first 1-3, or not grouped at all', () => {
    expect(readNumber('1,234,567.5', NUMBER_FORMATS[1])).toBe(1234567.5);
    expect(readNumber('1234567.5', NUMBER_FORMATS[1])).toBe(1234567.5);
    expect(readNumber('12,34.5', NUMBER_FORMATS[1])).toBe(undefined);
  });
});
