import { describe, it, expect } from 'vitest';
import { shares } from '@services/core/reports';

describe('shares', () => {
  it('gives each part its share of the sum of the positive parts, and none to a part below zero', () => {
    expect(shares([300, 100, -100])).toEqual([75, 25, null]);
    expect(shares([500, -100])).toEqual([100, null]);
  });

  it('a part of nothing has a share of 0, also when no part is above zero', () => {
    expect(shares([200, 0])).toEqual([100, 0]);
    expect(shares([0, 0])).toEqual([0, 0]);
    expect(shares([-5, 0])).toEqual([null, 0]);
    expect(shares([])).toEqual([]);
  });
});
