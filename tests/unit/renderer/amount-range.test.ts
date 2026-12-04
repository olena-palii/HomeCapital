import { describe, expect, it } from 'vitest';
import { amountRange } from '../../../src/pages/shared/amount-range';

describe('amountRange', () => {
  it('turns the typed bounds into numbers; an empty field or "." gives no bound, and two give none', () => {
    expect(amountRange({ from: '10', to: '20.5' })).toEqual({ from: 10, to: 20.5 });
    expect(amountRange({ from: '', to: '20' })).toEqual({ to: 20 });
    expect(amountRange({ from: '0', to: '.' })).toEqual({ from: 0 });
    expect(amountRange({ from: '', to: '' })).toBeUndefined();
    expect(amountRange({ from: '.', to: '' })).toBeUndefined();
  });
});
