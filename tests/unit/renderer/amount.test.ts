import { describe, expect, it } from 'vitest';
import { filterAmount } from '../../../src/components/base/amount';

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
