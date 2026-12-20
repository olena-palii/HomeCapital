import { describe, it, expect } from 'vitest';
import { inWholeMonths, wholeMonths } from '@services/core/periods';

describe('periods reasons', () => {
  it('whole months move a start that is not a 1st to the next month, and an end that is not a month end to the month before', () => {
    expect(wholeMonths({ from: '2025-06-15', to: '2025-12-20' })).toEqual({
      from: '2025-07-01',
      to: '2025-11-30',
      months: 5,
    });
  });

  it('a period without a whole month is its own whole months, counted by the months it touches', () => {
    expect(wholeMonths({ from: '2025-06-15', to: '2025-07-10' })).toEqual({
      from: '2025-06-15',
      to: '2025-07-10',
      months: 2,
    });
  });

  it('every month counts as whole in a period without a whole month, since its whole months are then the period itself', () => {
    const whole = wholeMonths({ from: '2025-06-15', to: '2025-07-10' });
    expect(inWholeMonths('2025-06-01', whole)).toBe(true);
    expect(inWholeMonths('2025-07-01', whole)).toBe(true);
    const aligned = wholeMonths({ from: '2025-06-15', to: '2025-09-10' });
    expect(inWholeMonths('2025-06-01', aligned)).toBe(false);
    expect(inWholeMonths('2025-07-01', aligned)).toBe(true);
  });
});
