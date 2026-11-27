import { describe, it, expect } from 'vitest';
import { unwrap } from '../helpers';
import { newServices } from './helpers';

describe('InstitutionService.import', () => {
  it('reads Name, Code, and Kind, without the code of a bank; a stored name is a duplicate; a kind other than bank or broker, or a broker without a code, fails the row', () => {
    const { institutions } = newServices();
    unwrap(institutions.create({ name: 'Monobank', kind: 'bank' }));

    const result = institutions.import([
      ['name', 'code', 'kind'],
      ['Interactive Brokers', 'ibkr', 'Broker'],
      ['Privatbank', 'pb', 'BANK'],
      ['monobank', '', 'bank'],
      ['Wallet', '', 'cash'],
      ['XTB', '', 'broker'],
    ]);

    expect([result.imported, result.duplicates, result.failed]).toEqual([2, 1, 2]);
    expect(result.failedRows).toEqual([
      ['name', 'code', 'kind', 'Error'],
      ['Wallet', '', 'cash', 'Invalid kind: cash. Expected format: bank | broker | exchange'],
      ['XTB', '', 'broker', 'Code is required'],
    ]);
    expect(institutions.list().items.map(({ name, code, kind }) => ({ name, code, kind }))).toEqual([
      { name: 'Interactive Brokers', code: 'IBKR', kind: 'broker' },
      { name: 'Monobank', code: null, kind: 'bank' },
      { name: 'Privatbank', code: null, kind: 'bank' },
    ]);
  });

  it('imports several banks without a code from one file', () => {
    const { institutions } = newServices();

    const result = institutions.import([
      ['code', 'name', 'kind'],
      ['', 'Monobank', 'Bank'],
      ['', 'Privatbank', 'Bank'],
      ['', 'Wise', 'Bank'],
    ]);

    expect([result.imported, result.duplicates, result.failed]).toEqual([3, 0, 0]);
    expect(institutions.list().items.map(({ name }) => name)).toEqual(['Monobank', 'Privatbank', 'Wise']);
  });
});
