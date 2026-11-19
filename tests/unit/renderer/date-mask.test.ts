import { describe, expect, it } from 'vitest';
import { filterDate } from '../../../src/components/base/date-mask';

describe('filterDate', () => {
  it('keeps up to 8 digits and puts the dashes after the 4th and the 6th', () => {
    expect(
      ['2000', '20001', '200012', '20001231', '2000-12-31', '2000123199', '31.12.2000', 'abc', ''].map(filterDate),
    ).toEqual(['2000', '2000-1', '2000-12', '2000-12-31', '2000-12-31', '2000-12-31', '3112-20-00', '', '']);
  });
});
