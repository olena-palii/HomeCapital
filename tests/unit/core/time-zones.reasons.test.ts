import { describe, it, expect } from 'vitest';
import { offsetOf } from '@services/core/time-zones';

describe('time zones reasons', () => {
  it('the offset of a date is read at noon, so a change of the clock at night does not decide it', () => {
    expect(offsetOf('Europe/Prague', '2025-03-30')).toBe('+02:00');
    expect(offsetOf('Europe/Prague', '2025-10-26')).toBe('+01:00');
  });
});
