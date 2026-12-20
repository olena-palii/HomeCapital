import { describe, expect, it } from 'vitest';
import { applyFormat, fittingFormats, stepCounts } from '../../../../src/csv';
import type { FormatStep, StatementFormat, StoredFormat } from '../../../../src/csv';

const keys = { amount: 'sum', currency: 'ccy' };

const step = (columns: Record<string, string>, more: Partial<FormatStep> = {}): FormatStep => ({
  name: 'Operations',
  filters: [],
  columns,
  fixed: {},
  sign: 'as-is',
  ...more,
});

const stored = (columns: Record<string, string>, more: Partial<StoredFormat> = {}): StoredFormat => ({
  id: 1,
  name: 'Northbank card',
  institution_id: 7,
  header: Object.keys(columns),
  steps: [step(columns)],
  last_used_at: null,
  ...more,
});

describe('fittingFormats', () => {
  it('a format fits a file whose header row has every column it assigns', () => {
    const format = stored({ Date: 'day', Amount: 'sum' });
    expect(fittingFormats([['Date', 'Amount', 'Note']], [format])).toEqual([{ format, headerRow: 1 }]);
  });

  it('a format with a column the file lacks does not fit', () => {
    expect(fittingFormats([['Date', 'Note']], [stored({ Date: 'day', Amount: 'sum' })])).toEqual([]);
  });

  it('header names are the same ignoring case, surrounding spaces, and text in round brackets', () => {
    const format = stored({ 'Card currency amount, (USD)': 'sum', Date: 'day' });
    expect(fittingFormats([[' date ', 'CARD CURRENCY AMOUNT, (UAH)']], [format])).toEqual([{ format, headerRow: 1 }]);
  });

  it('two headers of one file that differ only in their brackets are compared whole', () => {
    const format = stored({ 'Amount (2)': 'sum' });
    expect(fittingFormats([['Amount', 'Amount (2)']], [format])).toEqual([{ format, headerRow: 1 }]);
    expect(fittingFormats([['Amount', 'Amount (3)']], [format])).toEqual([]);
  });

  it('the header row is found below other rows, within the top 50', () => {
    const format = stored({ Date: 'day', Amount: 'sum' });
    const above = [['Statement of J. Doe'], ['Period', '01.03.2026 - 31.03.2026']];
    expect(fittingFormats([...above, ['Date', 'Amount']], [format])).toEqual([{ format, headerRow: 3 }]);
    const deep = [...Array.from({ length: 50 }, () => ['Summary']), ['Date', 'Amount']];
    expect(fittingFormats(deep, [format])).toEqual([]);
  });

  it('a header row is compared as the import names its headers: repeats numbered, blanks as Column N', () => {
    const repeat = stored({ Date: 'day', 'Amount (2)': 'sum' });
    expect(fittingFormats([['Date', 'Amount', 'amount']], [repeat])).toEqual([{ format: repeat, headerRow: 1 }]);
    const blank = stored({ Date: 'day', 'Column 2': 'sum' });
    expect(fittingFormats([['Date', '']], [blank])).toEqual([{ format: blank, headerRow: 1 }]);
  });

  it('a format fits only a header row that also has every column its steps filter by', () => {
    const filters = [{ column: 'Kind', condition: 'one-of' as const, values: ['Card'] }];
    const format = stored({}, { steps: [step({ Date: 'day', Amount: 'sum' }, { filters })] });
    expect(fittingFormats([['Date', 'Amount']], [format])).toEqual([]);
    expect(
      fittingFormats(
        [
          ['Date', 'Amount'],
          ['Date', 'Kind', 'Amount'],
        ],
        [format],
      ),
    ).toEqual([{ format, headerRow: 2 }]);
  });

  it('a format with no used column fits no file', () => {
    expect(fittingFormats([['Date', 'Amount']], [stored({}, { steps: [] })])).toEqual([]);
    expect(fittingFormats([['Date', 'Amount']], [stored({})])).toEqual([]);
  });

  it('of several fitting formats the one used last is first', () => {
    const never = stored({ Date: 'day' }, { id: 1, last_used_at: null });
    const before = stored({ Date: 'day' }, { id: 2, last_used_at: 100 });
    const last = stored({ Date: 'day' }, { id: 3, last_used_at: 200 });
    const ids = fittingFormats([['Date']], [never, before, last]).map(({ format }) => format.id);
    expect(ids).toEqual([3, 2, 1]);
  });
});

const cardWithTwoPurchasesAFeeAndATopUp = [
  ['Date', 'Kind', 'Amount'],
  ['2026-03-01', 'Card', '-12.50'],
  ['2026-03-02', 'Fee', '-1.00'],
  ['2026-03-03', 'Card', '-40.00'],
  ['2026-03-04', 'Top-up', '100.00'],
];

const cardFormat = (steps: FormatStep[]): StatementFormat => ({
  name: 'Northbank card',
  institution_id: 7,
  header: cardWithTwoPurchasesAFeeAndATopUp[0],
  steps,
});

describe('applyFormat', () => {
  it('a step gets the rows that pass its filters, header first', () => {
    const fees = step(
      { Date: 'day', Amount: 'sum', Kind: 'kind' },
      { name: 'Fees', filters: [{ column: 'Kind', condition: 'one-of', values: ['Fee'] }] },
    );
    const read = applyFormat(cardWithTwoPurchasesAFeeAndATopUp, cardFormat([fees]), keys);
    expect(read.steps.map(({ name, rows }) => ({ name, rows }))).toEqual([
      { name: 'Fees', rows: [cardWithTwoPurchasesAFeeAndATopUp[0], cardWithTwoPurchasesAFeeAndATopUp[2]] },
    ]);
  });

  it('applyFormat gives the number in the file of each row of a step, a row two steps take with the same number in both', () => {
    const fees = step(
      { Date: 'day', Amount: 'sum', Kind: 'kind' },
      { name: 'Fees', filters: [{ column: 'Kind', condition: 'one-of', values: ['Fee'] }] },
    );
    const everything = step({ Date: 'day', Amount: 'sum', Kind: 'kind' }, { name: 'All' });
    const read = applyFormat(cardWithTwoPurchasesAFeeAndATopUp, cardFormat([fees, everything]), keys);
    expect(read.steps.map(({ name, positions }) => ({ name, positions }))).toEqual([
      { name: 'Fees', positions: [2] },
      { name: 'All', positions: [1, 2, 3, 4] },
    ]);
  });

  it('a blank cell and a cell of a dash alone pass a filter of the empty value', () => {
    const file = [
      ['Date', 'Money out'],
      ['2026-03-01', ''],
      ['2026-03-02', ' - '],
      ['2026-03-03', '5.00'],
    ];
    const blank = step({ Date: 'day' }, { filters: [{ column: 'Money out', condition: 'one-of', values: [''] }] });
    const format = { ...cardFormat([blank]), header: file[0] };
    expect(applyFormat(file, format, keys).steps[0].rows).toEqual([file[0], file[1], file[2]]);
  });

  const taken = (cells: string[], filters: FormatStep['filters']) => {
    const file = [['Kind'], ...cells.map((cell) => [cell])];
    const format = { ...cardFormat([step({ Kind: 'kind' }, { filters })]), header: file[0] };
    return applyFormat(file, format, keys)
      .steps[0].rows.slice(1)
      .map(([cell]) => cell);
  };

  it('"one-of" keeps the rows whose trimmed cell is one of the values, "not-one-of" the others', () => {
    const cells = ['Card', ' Transfer ', '', 'Fee'];
    const values = ['Transfer', ''];
    expect(taken(cells, [{ column: 'Kind', condition: 'one-of', values }])).toEqual([' Transfer ', '']);
    expect(taken(cells, [{ column: 'Kind', condition: 'not-one-of', values }])).toEqual(['Card', 'Fee']);
  });

  it('"contains" keeps the rows whose cell contains the trimmed text, ignoring case; "not-contains" the others', () => {
    const cells = ['ATM withdrawal fee', 'Groceries', 'Monthly FEE'];
    expect(taken(cells, [{ column: 'Kind', condition: 'contains', text: ' Fee ' }])).toEqual([
      'ATM withdrawal fee',
      'Monthly FEE',
    ]);
    expect(taken(cells, [{ column: 'Kind', condition: 'not-contains', text: 'fee' }])).toEqual(['Groceries']);
  });

  it('a filter with no values, or with a blank text, is not applied', () => {
    const filters: FormatStep['filters'] = [
      { column: 'Kind', condition: 'one-of', values: [] },
      { column: 'Kind', condition: 'not-one-of', values: [] },
      { column: 'Kind', condition: 'contains', text: ' ' },
      { column: 'Kind', condition: 'not-contains', text: '' },
    ];
    for (const filter of filters) expect(taken(['Card', 'Fee'], [filter]), filter.condition).toEqual(['Card', 'Fee']);
  });

  it('a row is taken only when it passes every filter', () => {
    const filters: FormatStep['filters'] = [
      { column: 'Kind', condition: 'contains', text: 'card' },
      { column: 'Kind', condition: 'not-contains', text: 'transfer' },
    ];
    expect(taken(['Card', 'Card transfer', 'Fee'], filters)).toEqual(['Card']);
  });

  it('a row taken by two steps is in both', () => {
    const operation = step({ Date: 'day', Amount: 'sum' }, { name: 'Operations' });
    const fee = step(
      { Date: 'day' },
      { name: 'Fees', filters: [{ column: 'Kind', condition: 'one-of', values: ['Fee'] }] },
    );
    const [operations, fees] = applyFormat(cardWithTwoPurchasesAFeeAndATopUp, cardFormat([operation, fee]), keys).steps;
    expect(operations.rows).toContainEqual(cardWithTwoPurchasesAFeeAndATopUp[2]);
    expect(fees.rows).toContainEqual(cardWithTwoPurchasesAFeeAndATopUp[2]);
  });

  it('a row no step takes is untaken, and nothing else is left out', () => {
    const cards = step({ Date: 'day' }, { filters: [{ column: 'Kind', condition: 'one-of', values: ['Card'] }] });
    const read = applyFormat(cardWithTwoPurchasesAFeeAndATopUp, cardFormat([cards]), keys);
    expect(Object.keys(read)).toEqual(['steps', 'untaken']);
    expect(read.untaken).toEqual([
      cardWithTwoPurchasesAFeeAndATopUp[0],
      cardWithTwoPurchasesAFeeAndATopUp[2],
      cardWithTwoPurchasesAFeeAndATopUp[4],
    ]);
  });

  it('the sign of the amount of a step is handled as in the wizard', () => {
    const spent = step({ Date: 'day', Amount: 'sum' }, { sign: 'negative' });
    expect(applyFormat(cardWithTwoPurchasesAFeeAndATopUp, cardFormat([spent]), keys).steps[0].rows).toEqual([
      cardWithTwoPurchasesAFeeAndATopUp[0],
      ['2026-03-01', 'Card', '12.50'],
      ['2026-03-02', 'Fee', '1.00'],
      ['2026-03-03', 'Card', '40.00'],
    ]);
  });

  it('a step whose amount includes the commission hands the flag on with its rows, which the sign rule alone makes', () => {
    const included = step({ Date: 'day', Amount: 'sum' }, { name: 'Card', amount_includes_commission: true });
    const plain = step({ Date: 'day', Amount: 'sum' }, { name: 'Other', sign: 'invert' });
    const [withCommission, other] = applyFormat(
      cardWithTwoPurchasesAFeeAndATopUp,
      cardFormat([included, plain]),
      keys,
    ).steps;
    expect(withCommission.amount_includes_commission).toBe(true);
    expect(withCommission.rows).toEqual(cardWithTwoPurchasesAFeeAndATopUp);
    expect('amount_includes_commission' in other).toBe(false);
  });

  it('a step hands on who paid the commission only when it is the other side', () => {
    const included = { amount_includes_commission: true };
    const columns = { Date: 'day', Amount: 'sum' };
    const [cash, own] = applyFormat(
      cardWithTwoPurchasesAFeeAndATopUp,
      cardFormat([
        step(columns, { name: 'Cash', ...included, commission_paid_by: 'other-side' }),
        step(columns, { name: 'Card', ...included }),
      ]),
      keys,
    ).steps;
    expect(cash.commission_paid_by).toBe('other-side');
    expect('commission_paid_by' in own).toBe(false);
  });

  it('a value set by hand comes as a column of its own with that value in every row', () => {
    const fees = step(
      { Date: 'day', Amount: 'sum' },
      { filters: [{ column: 'Kind', condition: 'one-of', values: ['Fee'] }], fixed: { ccy: 'EUR', note: ' ' } },
    );
    const [read] = applyFormat(cardWithTwoPurchasesAFeeAndATopUp, cardFormat([fees]), keys).steps;
    expect(read.rows).toEqual([
      [...cardWithTwoPurchasesAFeeAndATopUp[0], 'ccy'],
      [...cardWithTwoPurchasesAFeeAndATopUp[2], 'EUR'],
    ]);
    expect(read.columns).toEqual({ Date: 'day', Amount: 'sum', ccy: 'ccy' });
  });

  it('a step with no currency takes the code in the brackets of the header of its amount', () => {
    const operations = step({ Date: 'day', 'Card currency amount, (USD)': 'sum' });
    const format = { ...cardFormat([operations]), header: ['Date', 'Card currency amount, (USD)'] };
    const file = [
      ['Date', 'Card currency amount, (UAH)'],
      ['2026-03-01', '-250.00'],
    ];
    const [read] = applyFormat(file, format, keys).steps;
    expect(read.rows).toEqual([
      [...file[0], 'ccy'],
      [...file[1], 'UAH'],
    ]);
    expect(read.columns).toEqual({ Date: 'day', 'Card currency amount, (UAH)': 'sum', ccy: 'ccy' });
  });

  it('a step that maps or sets a currency keeps it', () => {
    const file = [
      ['Date', 'Amount (UAH)', 'Currency'],
      ['2026-03-01', '-250.00', 'PLN'],
    ];
    const format = { ...cardFormat([]), header: file[0] };
    const mapped = step({ Date: 'day', 'Amount (UAH)': 'sum', Currency: 'ccy' });
    const set = step({ Date: 'day', 'Amount (UAH)': 'sum' }, { fixed: { ccy: 'EUR' } });
    const [byColumn, byHand] = applyFormat(file, { ...format, steps: [mapped, set] }, keys).steps;
    expect(byColumn.rows).toEqual(file);
    expect(byHand.rows).toEqual([
      [...file[0], 'ccy'],
      [...file[1], 'EUR'],
    ]);
  });
});

describe('stepCounts', () => {
  it('counts the rows each step takes and how many of them another step takes too', () => {
    const all = step({ Date: 'day', Amount: 'sum' }, { name: 'All' });
    const fees = step(
      { Date: 'day' },
      { name: 'Fees', filters: [{ column: 'Kind', condition: 'one-of', values: ['Fee'] }] },
    );
    const spentLeavesTheTopUpOutBySign = step({ Date: 'day', Amount: 'sum' }, { name: 'Spent', sign: 'negative' });
    expect(
      stepCounts(cardWithTwoPurchasesAFeeAndATopUp, cardFormat([all, fees, spentLeavesTheTopUpOutBySign]), keys),
    ).toEqual([
      { rows: 4, overlap: 3 },
      { rows: 1, overlap: 1 },
      { rows: 3, overlap: 3 },
    ]);
  });
});
