import { describe, it, expect } from 'vitest';
import { foldTopN } from '@services/core/reports';

const toOther = (rest: number[]) => rest.reduce((sum, n) => sum + n, 0);

describe('foldTopN', () => {
  it('keeps a list within the limit as is', () => {
    expect(foldTopN([5, 4, 3], 3, toOther)).toEqual({ items: [5, 4, 3], folded: [] });
    expect(foldTopN([], 3, toOther)).toEqual({ items: [], folded: [] });
  });

  it('folds the rest of a longer list into the last item', () => {
    expect(foldTopN([5, 4, 3, 2, 1], 3, toOther)).toEqual({ items: [5, 4, 6], folded: [3, 2, 1] });
  });

  it('with a limit below 1 keeps no item and folds them all', () => {
    expect(foldTopN([5, 4, 3], 0, toOther)).toEqual({ items: [], folded: [5, 4, 3] });
    expect(foldTopN([5, 4, 3], -2, toOther)).toEqual({ items: [], folded: [5, 4, 3] });
  });
});
