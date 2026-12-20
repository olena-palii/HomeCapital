import { describe, expect, it } from 'vitest';
import { distinctValues, signedRow, VALUE_CHOICE_LIMIT } from '../../../../src/csv';
import type { AmountSign } from '../../../../src/csv';

const spentWithMinus = [
  ['Date', 'Amount', 'Kind'],
  ['2026-01-01', '-125.50', 'Card'],
  ['2026-01-02', '300', 'Transfer'],
  ['2026-01-03', '0.00', 'Card'],
];

const signed = (file: string[][], column: number, sign: AmountSign) =>
  file.slice(1).flatMap((row) => {
    const kept = signedRow(row, column, sign);
    return kept ? [kept] : [];
  });

describe('signedRow', () => {
  it('with "as-is" keeps every row as it is', () => {
    expect(signed(spentWithMinus, 1, 'as-is')).toEqual(spentWithMinus.slice(1));
  });

  it('"negative" keeps the rows whose amount starts with a minus and removes the minus', () => {
    expect(signed(spentWithMinus, 1, 'negative')).toEqual([['2026-01-01', '125.50', 'Card']]);
  });

  it('an amount is negative when it starts with "-" or "−", spaces aside; "(125.50)" and "125.50-" are not', () => {
    const file = [['Amount'], ['−10'], [' - 20'], ['(125.50)'], ['125.50-']];
    expect(signed(file, 0, 'negative')).toEqual([['10'], ['20']]);
  });

  it('"positive" keeps the amounts greater than 0, "non-negative" those and the zero ones, with the sign kept', () => {
    expect(signed(spentWithMinus, 1, 'positive')).toEqual([spentWithMinus[2]]);
    expect(signed(spentWithMinus, 1, 'non-negative')).toEqual([spentWithMinus[2], spentWithMinus[3]]);
  });

  it('"non-positive" keeps the negative and the zero amounts and removes the minus; "-0.00" is zero', () => {
    const file = [['Amount'], ['-5'], ['0'], ['-0.00'], ['7']];
    expect(signed(file, 0, 'non-positive')).toEqual([['5'], ['0'], ['0.00']]);
    expect(signed(file, 0, 'negative')).toEqual([['5']]);
  });

  it('"invert" keeps every row, removes the minus of a negative amount, and gives one to a positive amount', () => {
    const file = [['Amount'], ['-125.50'], [' − 20'], ['300'], [' 7,5'], ['0.00'], ['-0'], ['n/a'], ['']];
    expect(signed(file, 0, 'invert')).toEqual([['125.50'], ['20'], ['-300'], ['-7,5'], ['0.00'], ['0'], ['n/a'], ['']]);
  });

  it('"absolute" keeps every row and removes the minus', () => {
    expect(signed(spentWithMinus, 1, 'absolute')).toEqual([
      ['2026-01-01', '125.50', 'Card'],
      spentWithMinus[2],
      spentWithMinus[3],
    ]);
  });

  it('an amount cell with no digit passes every amount rule unchanged', () => {
    const file = [['Amount'], [''], ['n/a'], ['-']];
    for (const sign of ['as-is', 'absolute', 'negative', 'positive', 'non-negative', 'non-positive'] as const)
      expect(signed(file, 0, sign), sign).toEqual(file.slice(1));
  });
});

describe('distinctValues', () => {
  it('gives the trimmed values of a column once each, in file order, a blank one as ""', () => {
    const file = [['Kind'], ['Card'], [' Fee'], [''], ['Card'], ['Fee '], []];
    expect(distinctValues(file, 0)).toEqual(['Card', 'Fee', '']);
  });

  it('with dashBlank, a cell of a dash alone is a blank value, as a statement format reads it', () => {
    const file = [['Kind'], ['Card'], ['-'], ['\u2212'], [' \u2013 '], ['\u2014'], [''], ['--']];
    expect(distinctValues(file, 0, { dashBlank: true })).toEqual(['Card', '', '--']);
    expect(distinctValues(file, 0)).toEqual(['Card', '-', '\u2212', '\u2013', '\u2014', '', '--']);
  });

  it('gives null for a column with more than 50 distinct values, and the values for one with exactly 50', () => {
    const column = (count: number) => [['Id'], ...Array.from({ length: count }, (_, index) => [String(index)])];
    expect(VALUE_CHOICE_LIMIT).toBe(50);
    expect(distinctValues(column(50), 0)).toHaveLength(50);
    expect(distinctValues(column(51), 0)).toBeNull();
  });
});
