import { describe, it, expect } from 'vitest';
import { fromUtc, offsetOf, toUtc } from '@services';

describe('toUtc', () => {
  it('14:30 in Prague in July is 12:30 UTC, and in January 13:30 UTC', () => {
    expect(toUtc('2026-07-15', '14:30:00', 'Europe/Prague')).toEqual({ date: '2026-07-15', time: '12:30:00' });
    expect(toUtc('2026-01-15', '14:30:00', 'Europe/Prague')).toEqual({ date: '2026-01-15', time: '13:30:00' });
  });
});

describe('toUtc across days and years', () => {
  it('00:30 on 1 January in Prague is 23:30 of 31 December UTC', () => {
    expect(toUtc('2027-01-01', '00:30:00', 'Europe/Prague')).toEqual({ date: '2026-12-31', time: '23:30:00' });
  });

  it('a time in UTC is itself', () => {
    expect(toUtc('2026-07-15', '23:59:59', 'UTC')).toEqual({ date: '2026-07-15', time: '23:59:59' });
  });

  it('a statement of 2015 is moved by the rules of 2015: Moscow kept UTC+04:00 the whole year from 2011 to October 2014, and UTC+03:00 since', () => {
    expect(toUtc('2013-01-15', '12:00:00', 'Europe/Moscow')).toEqual({ date: '2013-01-15', time: '08:00:00' });
    expect(toUtc('2015-07-15', '12:00:00', 'Europe/Moscow')).toEqual({ date: '2015-07-15', time: '09:00:00' });
  });
});

describe('toUtc when the clock changes', () => {
  it('a time that happens twice when the clock goes back is the first of the two, as on 25 October 2026 Prague goes from 03:00 back to 02:00: 02:30 happens at 00:30 and at 01:30 UTC', () => {
    expect(toUtc('2026-10-25', '02:30:00', 'Europe/Prague')).toEqual({ date: '2026-10-25', time: '00:30:00' });
  });
});

describe('toUtc when the clock goes forward', () => {
  it('a time that does not happen when the clock goes forward is read an hour later, as on 29 March 2026 Prague goes from 02:00 to 03:00: 02:30 is read as 03:30, which is 01:30 UTC', () => {
    expect(toUtc('2026-03-29', '02:30:00', 'Europe/Prague')).toEqual({ date: '2026-03-29', time: '01:30:00' });
  });
});

describe('toUtc in a zone more than 12 hours ahead of UTC', () => {
  it('a time that happens twice in Auckland is the first of the two, as on 5 April 2026 Auckland goes from 03:00 back to 02:00: 02:30 happens at 13:30 and at 14:30 UTC', () => {
    expect(toUtc('2026-04-05', '02:30:00', 'Pacific/Auckland')).toEqual({ date: '2026-04-04', time: '13:30:00' });
  });

  it('a time that does not happen in Auckland is read an hour later, as on 27 September 2026 Auckland goes from 02:00 to 03:00: 02:30 is read as 03:30, which is 14:30 UTC', () => {
    expect(toUtc('2026-09-27', '02:30:00', 'Pacific/Auckland')).toEqual({ date: '2026-09-26', time: '14:30:00' });
  });

  it('a time just before the clock goes forward in Chatham keeps the offset before the change, as on 27 September 2026 Chatham goes from 02:45 to 03:45 at UTC+12:45: 02:30 is 13:45 UTC', () => {
    expect(toUtc('2026-09-27', '02:30:00', 'Pacific/Chatham')).toEqual({ date: '2026-09-26', time: '13:45:00' });
  });
});

describe('offsetOf', () => {
  it('the offset of a zone on a date is answered as +01:00', () => {
    expect(offsetOf('Europe/Prague', '2026-01-01')).toBe('+01:00');
    expect(offsetOf('Europe/Prague', '2026-07-01')).toBe('+02:00');
    expect(offsetOf('America/New_York', '2026-01-01')).toBe('-05:00');
    expect(offsetOf('Asia/Kolkata', '2026-01-01')).toBe('+05:30');
    expect(offsetOf('UTC', '2026-01-01')).toBe('+00:00');
  });
});

describe('fromUtc', () => {
  const seconds = (instant: string) => Date.parse(instant) / 1000;

  it('gives the wall clock of a zone in winter and in summer time', () => {
    expect(fromUtc(seconds('2026-01-15T22:30:00Z'), 'Europe/Kyiv')).toEqual({ date: '2026-01-16', time: '00:30:00' });
    expect(fromUtc(seconds('2026-07-15T12:30:45Z'), 'Europe/Kyiv')).toEqual({ date: '2026-07-15', time: '15:30:45' });
  });
});
