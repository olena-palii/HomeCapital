import { describe, expect, it } from 'vitest';
import { autoMap, missingGroups, missingNeeds, missingRequired } from '../../../../src/csv';
import type { ImportField, ImportMode } from '../../../../src/csv';

const fields: ImportField[] = [
  { key: 'name', label: 'Name', required: true },
  { key: 'category_id', label: 'Category', required: false },
  { key: 'type', label: 'Type', required: false },
];

describe('autoMap', () => {
  it('maps a column whose header is the key or the label of a field, ignoring case', () => {
    expect(autoMap(['NAME', 'category', 'Category_ID (2)', 'Note'], fields)).toEqual({ 0: 'name', 1: 'category_id' });
    expect(autoMap(['Category_Id'], fields)).toEqual({ 0: 'category_id' });
  });

  it('maps each field to the first column that matches it only', () => {
    expect(autoMap(['Type', 'Name', 'type'], fields)).toEqual({ 0: 'type', 1: 'name' });
  });
});

describe('autoMap aliases', () => {
  const importedExpenseFieldsWithoutConvertedAmounts: ImportField[] = [
    { key: 'date', label: 'Date', required: true },
    { key: 'original_amount', label: 'Original Amount', required: true, aliases: ['Amount'] },
    { key: 'original_currency', label: 'Original Currency', required: true, aliases: ['Currency'] },
  ];

  it('a field with no column of its key or label is mapped from a column whose header is an alias, ignoring case', () => {
    expect(autoMap(['Note', 'AMOUNT'], importedExpenseFieldsWithoutConvertedAmounts)).toEqual({ 1: 'original_amount' });
  });

  it('a file exported from Expenses maps Original Amount and Original Currency and leaves Amount and Currency unmapped', () => {
    const header = ['Date', 'Amount', 'Currency', 'Original Amount', 'Original Currency', 'Category'];

    expect(autoMap(header, importedExpenseFieldsWithoutConvertedAmounts)).toEqual({
      0: 'date',
      3: 'original_amount',
      4: 'original_currency',
    });
  });

  it('a file from another app with only Amount and Currency maps them to Original Amount and Original Currency', () => {
    expect(autoMap(['Date', 'Amount', 'Currency'], importedExpenseFieldsWithoutConvertedAmounts)).toEqual({
      0: 'date',
      1: 'original_amount',
      2: 'original_currency',
    });
  });
});

describe('missingRequired', () => {
  const required: ImportField[] = [
    { key: 'date', label: 'Date', required: true },
    { key: 'note', label: 'Note', required: false },
    { key: 'amount', label: 'Amount', required: true },
  ];

  it('lists the required fields no column is mapped to, in field order', () => {
    expect(missingRequired({}, required).map((f) => f.key)).toEqual(['date', 'amount']);
    expect(missingRequired({ 0: 'note', 1: 'amount' }, required).map((f) => f.key)).toEqual(['date']);
    expect(missingRequired({ 3: 'amount', 0: 'date' }, required)).toEqual([]);
  });
});

describe('missingGroups', () => {
  const balanceFields: ImportField[] = [
    { key: 'date', label: 'Date', required: true },
    { key: 'institution', label: 'Institution', required: false },
    { key: 'account', label: 'Account Name', required: false },
    { key: 'description', label: 'Description', required: false },
  ];
  const groups = [{ name: 'account', fields: ['institution', 'account'] }];
  const labels = (mapping: Record<number, string>, fixed = {}) =>
    missingGroups(mapping, balanceFields, groups, fixed).map((group) => [
      group.name,
      group.fields.map((field) => field.label),
    ]);

  it('lists a group none of whose fields has a column or a value set by hand, with its fields in field order', () => {
    expect(labels({ 0: 'date', 1: 'description' })).toEqual([['account', ['Institution', 'Account Name']]]);
    expect(labels({}, { account: ' ' })).toEqual([['account', ['Institution', 'Account Name']]]);
  });

  it('a group with one field mapped or set by hand is not missing', () => {
    expect(labels({ 2: 'account' })).toEqual([]);
    expect(labels({}, { institution: 'Monobank' })).toEqual([]);
    expect(missingGroups({}, balanceFields)).toEqual([]);
  });
});

describe('values set by hand', () => {
  const incomeFields: ImportField[] = [
    { key: 'date', label: 'Date', required: true },
    { key: 'original_amount', label: 'Original Amount', required: true },
    { key: 'original_currency', label: 'Original Currency', required: true },
    { key: 'description', label: 'Description', required: false },
  ];

  it('a required field with a value set by hand is not missing; a blank value still is', () => {
    const mapping = { 0: 'date', 1: 'original_amount' };
    expect(missingRequired(mapping, incomeFields).map((f) => f.key)).toEqual(['original_currency']);
    expect(missingRequired(mapping, incomeFields, { original_currency: '  ' }).map((f) => f.key)).toEqual([
      'original_currency',
    ]);
    expect(missingRequired(mapping, incomeFields, { original_currency: 'USD' })).toEqual([]);
  });
});

describe('import modes', () => {
  const sideFields: ImportField[] = [
    { key: 'type', label: 'Type', required: false },
    { key: 'amount', label: 'Amount', required: false },
    { key: 'currency', label: 'Currency', required: false },
    { key: 'sent_amount', label: 'Sent Amount', required: false },
    { key: 'sent_currency', label: 'Sent Currency', required: false },
    { key: 'received_amount', label: 'Received Amount', required: false },
    { key: 'received_currency', label: 'Received Currency', required: false },
  ];
  const both: ImportMode = {
    key: 'both',
    fields: ['type'],
    sections: [
      { name: 'Sent', fields: ['sent_amount', 'sent_currency'] },
      { name: 'Received', fields: ['received_amount', 'received_currency'] },
    ],
    needs: [
      [
        { name: 'amount', fields: ['sent_amount'] },
        { name: 'currency', fields: ['sent_currency'] },
      ],
      [
        { name: 'amount', fields: ['received_amount'] },
        { name: 'currency', fields: ['received_currency'] },
      ],
    ],
  };

  it('a mode needs every group of one of its ways; what is missing is named from the way closest to complete', () => {
    expect(missingNeeds({}, sideFields, both)).toEqual(['amount', 'currency']);
    expect(missingNeeds({ 0: 'received_amount' }, sideFields, both)).toEqual(['currency']);
    expect(missingNeeds({ 0: 'received_amount' }, sideFields, both, { received_currency: 'EUR' })).toEqual([]);
    expect(missingNeeds({ 0: 'sent_amount' }, sideFields, both, { received_currency: 'EUR' })).toEqual(['currency']);
  });
});
