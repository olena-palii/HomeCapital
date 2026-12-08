import { describe, expect, it } from 'vitest';
import { filterAmount, filterSignedAmount } from '../../../src/components/base/amount';

describe('filterAmount', () => {
  it('keeps digits and one decimal point: a comma becomes a point, everything else is dropped', () => {
    expect(['12,5', '1.2.3', '-5 €', '1 234,50', 'abc', '0.00', ''].map(filterAmount)).toEqual([
      '12.5',
      '1.23',
      '5',
      '1234.50',
      '',
      '0.00',
      '',
    ]);
  });
});

describe('filterSignedAmount', () => {
  it('keeps a minus the text starts with, and drops one anywhere else', () => {
    expect(['-4000,5', ' \u2212 12', '5-3', '-', '12.5', '--1'].map(filterSignedAmount)).toEqual([
      '-4000.5',
      '-12',
      '53',
      '-',
      '12.5',
      '-1',
    ]);
  });
});
