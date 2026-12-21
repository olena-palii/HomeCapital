import { describe, it, expect } from 'vitest';
import { syncWindows } from '@services/bank-sync';

describe('syncWindows', () => {
  it('syncWindows cuts a stretch into windows of at most the size, oldest first, the last ending at the end', () => {
    expect(syncWindows(0, 250, 100)).toEqual([
      { from: 0, to: 100 },
      { from: 100, to: 200 },
      { from: 200, to: 250 },
    ]);
    expect(syncWindows(0, 100, 100)).toEqual([{ from: 0, to: 100 }]);
    expect(syncWindows(100, 100, 100)).toEqual([]);
    expect(syncWindows(200, 100, 100)).toEqual([]);
  });
});
