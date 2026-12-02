import { describe, it, expect } from 'vitest';
import { trailingWholeMonths } from '@services/core/periods';

describe('trailingWholeMonths', () => {
  it('ends on a month end as given and otherwise on the month before, across a year and a leap February', () => {
    expect(trailingWholeMonths('2026-04-15', 12)).toMatchObject({ from: '2025-04-01', to: '2026-03-31' });
    expect(trailingWholeMonths('2026-03-31', 12)).toMatchObject({ from: '2025-04-01', to: '2026-03-31' });
    expect(trailingWholeMonths('2026-01-10', 3)).toMatchObject({ from: '2025-10-01', to: '2025-12-31' });
    expect(trailingWholeMonths('2024-02-29', 1)).toMatchObject({ from: '2024-02-01', to: '2024-02-29' });
    expect(trailingWholeMonths('2024-03-05', 2)).toMatchObject({ from: '2024-01-01', to: '2024-02-29' });
  });
});
