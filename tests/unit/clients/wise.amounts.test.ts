import { describe, it, expect } from 'vitest';
import { activityAmount } from '@services/clients/banks/wise';

describe('activityAmount', () => {
  it('activityAmount reads an amount without a sign, one in positive with a plus, and one with thousands and decimals', () => {
    expect(activityAmount('218 CZK')).toEqual({ amount: 218, currency: 'CZK', sign: null });
    expect(activityAmount('<positive>+ 3.09 EUR</positive>')).toEqual({ amount: 3.09, currency: 'EUR', sign: 'in' });
    expect(activityAmount('2,000 USD')).toEqual({ amount: 2000, currency: 'USD', sign: null });
    expect(activityAmount('<positive>+ 10,993.89 USD</positive>')).toEqual({
      amount: 10993.89,
      currency: 'USD',
      sign: 'in',
    });
    expect(activityAmount('49,977.84 CZK')).toEqual({ amount: 49977.84, currency: 'CZK', sign: null });
  });

  it('activityAmount reads none from a list of currencies, an empty text, and a text with another shape', () => {
    expect(activityAmount('CZK, USD')).toBeNull();
    expect(activityAmount('')).toBeNull();
    expect(activityAmount('   ')).toBeNull();
    expect(activityAmount('about 12 EUR')).toBeNull();
    expect(activityAmount('12 EURO')).toBeNull();
    expect(activityAmount('12')).toBeNull();
    expect(activityAmount('<positive>+ 12 EUR')).toBeNull();
  });

  it('activityAmount reads a comma only as the mark of whole groups of three digits', () => {
    expect(activityAmount('1,234 CZK')).toEqual({ amount: 1234, currency: 'CZK', sign: null });
    expect(activityAmount('1,234,567.5 CZK')).toEqual({ amount: 1234567.5, currency: 'CZK', sign: null });
    expect(activityAmount('12,34 EUR')).toBeNull();
    expect(activityAmount('1,,2 EUR')).toBeNull();
    expect(activityAmount('1,23,456 EUR')).toBeNull();
    expect(activityAmount('1234,567 EUR')).toBeNull();
    expect(activityAmount(',5 EUR')).toBeNull();
  });
});
