import { describe, expect, it } from 'vitest';
import { dayOf } from '../../../src/components/base/date-mask';

describe('dayOf reasons', () => {
  it('a year from 0000 to 0099 is no day: new Date reads it as 1900 to 1999', () => {
    expect(dayOf('0099-01-01')).toBeUndefined();
    expect(dayOf('0050-06-15')).toBeUndefined();
  });

  it('a day past the end of its month is no day: new Date moves it to the next month', () => {
    expect(dayOf('2026-02-30')).toBeUndefined();
    expect(dayOf('2026-02-28')?.getDate()).toBe(28);
  });
});
