import { describe, expect, it } from 'vitest';
import { typedPrice } from '../../../src/pages/shared/operations';

describe('typedPrice', () => {
  it('is the amount divided by the quantity, and none for an amount below 0', () => {
    expect(typedPrice('7.3', '1000')).toBeCloseTo(136.986301, 6);
    expect(typedPrice('2', '-20')).toBeNull();
    expect(typedPrice('0', '20')).toBeNull();
    expect(typedPrice('', '20')).toBeNull();
  });
});
