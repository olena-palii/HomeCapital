import { describe, expect, it } from 'vitest';
import { feeTypeLabel } from '../../../src/pages/fees/feeTypes';

describe('feeTypeLabel', () => {
  it('names the type of a fee as its page does, and none for a fee without one', () => {
    expect(feeTypeLabel('commissions', 'atm')).toBe('ATM');
    expect(feeTypeLabel('taxes', 'social')).toBe('Social');
    expect(feeTypeLabel('taxes', null)).toBeNull();
  });

  it('an External fee of an unknown type is External, not Unknown; one of a known type keeps it before External', () => {
    expect(feeTypeLabel('commissions', 'unknown', true)).toBe('External');
    expect(feeTypeLabel('taxes', 'unknown', true)).toBe('External');
    expect(feeTypeLabel('commissions', 'banking', true)).toBe('Banking, External');
    expect(feeTypeLabel('commissions', 'unknown', false)).toBe('Unknown');
  });
});
