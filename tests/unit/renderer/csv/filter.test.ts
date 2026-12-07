import { describe, expect, it } from 'vitest';
import { distinctValues, filterRows, VALUE_CHOICE_LIMIT } from '../../../../src/csv';
import type { ColumnFilter } from '../../../../src/csv';

/** A statement: money spent with a minus, money received without. */
const rows = [
  ['Date', 'Amount', 'Kind'],
  ['2026-01-01', '-125.50', 'Card'],
  ['2026-01-02', '300', 'Transfer'],
  ['2026-01-03', '0.00', 'Card'],
];

describe('filterRows', () => {
  it('with "as-is" and no filters returns every row, header first, and counts the data rows', () => {
    expect(filterRows(rows, { amountColumn: 1, sign: 'as-is', filters: [] })).toEqual({ rows, kept: 3, total: 3 });
  });

  it('"negative" keeps the rows whose amount starts with a minus and removes the minus', () => {
    expect(filterRows(rows, { amountColumn: 1, sign: 'negative', filters: [] })).toEqual({
      rows: [rows[0], ['2026-01-01', '125.50', 'Card']],
      kept: 1,
      total: 3,
    });
  });

  it('an amount is negative when it starts with "-" or "−", spaces aside; "(125.50)" and "125.50-" are not', () => {
    const file = [['Amount'], ['−10'], [' - 20'], ['(125.50)'], ['125.50-']];
    expect(filterRows(file, { amountColumn: 0, sign: 'negative', filters: [] }).rows).toEqual([
      ['Amount'],
      ['10'],
      ['20'],
    ]);
  });

  it('"positive" keeps the amounts greater than 0, "non-negative" those and the zero ones, with the sign kept', () => {
    expect(filterRows(rows, { amountColumn: 1, sign: 'positive', filters: [] }).rows).toEqual([rows[0], rows[2]]);
    expect(filterRows(rows, { amountColumn: 1, sign: 'non-negative', filters: [] }).rows).toEqual([
      rows[0],
      rows[2],
      rows[3],
    ]);
  });

  it('"non-positive" keeps the negative and the zero amounts and removes the minus; "-0.00" is zero', () => {
    const file = [['Amount'], ['-5'], ['0'], ['-0.00'], ['7']];
    expect(filterRows(file, { amountColumn: 0, sign: 'non-positive', filters: [] }).rows).toEqual([
      ['Amount'],
      ['5'],
      ['0'],
      ['0.00'],
    ]);
    expect(filterRows(file, { amountColumn: 0, sign: 'negative', filters: [] }).rows).toEqual([['Amount'], ['5']]);
  });

  it('"invert" keeps every row, removes the minus of a negative amount, and gives one to a positive amount', () => {
    const file = [['Amount'], ['-125.50'], [' − 20'], ['300'], [' 7,5'], ['0.00'], ['-0'], ['n/a'], ['']];
    expect(filterRows(file, { amountColumn: 0, sign: 'invert', filters: [] })).toEqual({
      rows: [['Amount'], ['125.50'], ['20'], ['-300'], ['-7,5'], ['0.00'], ['0'], ['n/a'], ['']],
      kept: 8,
      total: 8,
    });
  });

  it('"absolute" keeps every row and removes the minus', () => {
    expect(filterRows(rows, { amountColumn: 1, sign: 'absolute', filters: [] })).toEqual({
      rows: [rows[0], ['2026-01-01', '125.50', 'Card'], rows[2], rows[3]],
      kept: 3,
      total: 3,
    });
  });

  it('an amount cell with no digit passes every amount rule unchanged', () => {
    const file = [['Amount'], [''], ['n/a'], ['-']];
    for (const sign of ['as-is', 'absolute', 'negative', 'positive', 'non-negative', 'non-positive'] as const)
      expect(filterRows(file, { amountColumn: 0, sign, filters: [] }).rows, sign).toEqual(file);
  });

  it('without an amount column the amount rule is not applied', () => {
    const file = [['Change'], ['-1'], ['2']];
    expect(filterRows(file, { sign: 'negative', filters: [] })).toEqual({ rows: file, kept: 2, total: 2 });
  });

  it('"one-of" keeps the rows whose trimmed cell is one of the values, "not-one-of" the others; a blank cell is the value ""', () => {
    const file = [['Kind'], ['Card'], [' Transfer '], [''], ['Fee']];
    const filtered = (condition: 'one-of' | 'not-one-of', values: string[]) =>
      filterRows(file, { sign: 'as-is', filters: [{ column: 0, condition, values }] }).rows.slice(1);
    expect(filtered('one-of', ['Transfer', ''])).toEqual([[' Transfer '], ['']]);
    expect(filtered('not-one-of', ['Transfer', ''])).toEqual([['Card'], ['Fee']]);
  });

  it('"contains" keeps the rows whose cell contains the trimmed text, ignoring case; "not-contains" the others', () => {
    const file = [['Description'], ['ATM withdrawal fee'], ['Groceries'], ['Monthly FEE']];
    const filtered = (condition: 'contains' | 'not-contains', text: string) =>
      filterRows(file, { sign: 'as-is', filters: [{ column: 0, condition, text }] }).rows.slice(1);
    expect(filtered('contains', ' Fee ')).toEqual([['ATM withdrawal fee'], ['Monthly FEE']]);
    expect(filtered('not-contains', 'fee')).toEqual([['Groceries']]);
  });

  it('a filter with no values, or with a blank text, is not applied', () => {
    const file = [['Kind'], ['Card'], ['Fee']];
    const filters: ColumnFilter[] = [
      { column: 0, condition: 'one-of', values: [] },
      { column: 0, condition: 'not-one-of', values: [] },
      { column: 0, condition: 'contains', text: ' ' },
      { column: 0, condition: 'not-contains', text: '' },
    ];
    for (const filter of filters)
      expect(filterRows(file, { sign: 'as-is', filters: [filter] }).rows, filter.condition).toEqual(file);
  });

  it('a row is kept only when it passes the amount rule and every filter', () => {
    const file = [
      ['Amount', 'Kind', 'Description'],
      ['-10', 'Card', 'Groceries'],
      ['-20', 'Card', 'Own transfer'],
      ['-30', 'Fee', 'Groceries'],
      ['40', 'Card', 'Groceries'],
    ];
    expect(
      filterRows(file, {
        amountColumn: 0,
        sign: 'negative',
        filters: [
          { column: 1, condition: 'one-of', values: ['Card'] },
          { column: 2, condition: 'not-contains', text: 'transfer' },
        ],
      }),
    ).toEqual({ rows: [file[0], ['10', 'Card', 'Groceries']], kept: 1, total: 4 });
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
