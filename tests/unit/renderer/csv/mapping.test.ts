import { describe, expect, it } from 'vitest';
import { autoMap, missingRequired } from '../../../../src/csv';
import type { ImportField } from '../../../../src/csv';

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
