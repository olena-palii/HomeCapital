import { describe, it, expect } from 'vitest';
import { readTime, readTimeAfterDate } from '@services';

describe('readTime', () => {
  it('reads a time alone, with or without seconds, and with AM or PM', () => {
    expect(['17:44', '17:44:31', '2:05 PM', '12:30 am', '9:05PM'].map(readTime)).toEqual([
      '17:44:00',
      '17:44:31',
      '14:05:00',
      '00:30:00',
      '21:05:00',
    ]);
  });

  it('reads a time alone with a fraction of a second and a time zone', () => {
    expect(['17:44:31.250+02:00', '17:44:31Z', '17:44:31,5'].map(readTime)).toEqual([
      '17:44:31',
      '17:44:31',
      '17:44:31',
    ]);
  });

  it('reads nothing from a date, a date with a time, or what is no time as a whole', () => {
    expect(
      [
        '2025-12-24',
        '24.12.2025',
        '12/24/2025',
        '',
        '25:00',
        '13:05 PM',
        '24.12.2025 17:44:31',
        '2025-12-24T17:44:31',
        'not-a-time 12:30',
      ].map(readTime),
    ).toEqual(Array(9).fill(undefined));
  });
});

describe('readTimeAfterDate', () => {
  it('reads the time after a date, with a space or T, a fraction of a second, and a time zone', () => {
    expect(
      ['24.12.2025 17:44:31', '2025-12-24T17:44:31', '2025-12-24T17:44:31.250Z', '2025-12-24 17:44:31+02:00'].map(
        readTimeAfterDate,
      ),
    ).toEqual(['17:44:31', '17:44:31', '17:44:31', '17:44:31']);
  });

  it('reads nothing from a date alone or a time that is no time', () => {
    expect(['2025-12-24', '24.12.2025', '', '24.12.2025 25:00'].map(readTimeAfterDate)).toEqual(
      Array(4).fill(undefined),
    );
  });
});
