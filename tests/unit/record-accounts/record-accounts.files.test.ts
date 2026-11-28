import { describe, it, expect } from 'vitest';
import { accountsSetup, unwrap } from './helpers';

const HEADER = ['date', 'institution', 'account_type', 'account', 'last_four', 'original_amount', 'original_currency'];
const COLUMNS = [...HEADER] as never[];

describe('the account of a record in files', () => {
  it('an export names the account by four columns, empty for Unknown, and is imported back with the accounts', () => {
    const { services, expense, account } = accountsSetup();
    const black = account({ name: 'Black', type: 'card', last_four: '1234' });
    expense({ account_id: black.id, original_amount: 7 });
    expense({ original_amount: 9 });
    const file = unwrap(services.expenses.export({ sortBy: 'id', sortOrder: 'asc' }, COLUMNS));
    expect(file).toEqual([
      HEADER,
      ['2026-03-10', 'Oschadbank', 'Card', 'Black', '1234', '7', 'EUR'],
      ['2026-03-10', '', '', '', '', '9', 'EUR'],
    ]);
    unwrap(services.expenses.batchDelete({}));
    expect(services.expenses.import(file)).toMatchObject({ imported: 2, failed: 0 });
    expect(
      services.expenses.list({ sortBy: 'original_amount', sortOrder: 'asc' }).items.map((row) => row.account_id),
    ).toEqual([black.id, null]);
  });

  it('a row without any part of an account is stored with Unknown; an account not found, or several, fail the row', () => {
    const { services, account } = accountsSetup();
    account({ name: 'Black', last_four: '1111' });
    account({ name: 'Black', last_four: '2222' });
    const result = services.expenses.import([
      HEADER,
      ['2026-03-10', '', '', '', '', '1', 'EUR'],
      ['2026-03-10', 'Oschadbank', '', 'Blak', '', '2', 'EUR'],
      ['2026-03-10', '', '', 'Black', '', '3', 'EUR'],
      ['2026-03-10', '', 'Account', '', '2222', '4', 'EUR'],
    ]);
    expect(result).toMatchObject({ imported: 2, failed: 2 });
    expect(result.failedRows.map((row) => row[row.length - 1])).toEqual([
      'Error',
      "Couldn't find the account by institution=Oschadbank, name=Blak",
      'Several accounts match name=Black',
    ]);
    expect(result.failedRows[0]).toEqual([...HEADER, 'Error']);
    expect(services.accounts.list().total).toBe(services.accounts.choices().length);
  });

  it('a row in another currency than its account, or on a crypto account, fails with the reason', () => {
    const { services, account } = accountsSetup();
    account({ name: 'Hryvnia', currency: 'UAH' });
    const binance = unwrap(services.institutions.create({ name: 'Binance', kind: 'exchange' }));
    account({ institution_id: binance.id, name: 'Spot', type: 'crypto' });
    const result = services.expenses.import([
      HEADER,
      ['2026-03-10', '', '', 'Hryvnia', '', '1', 'EUR'],
      ['2026-03-10', 'Binance', '', 'Spot', '', '2', 'EUR'],
      ['2026-03-10', '', '', 'Hryvnia', '', '3', 'UAH'],
    ]);
    expect(result).toMatchObject({ imported: 1, failed: 2 });
    expect(result.failedRows.slice(1).map((row) => row[row.length - 1])).toEqual([
      'UAH Account is selected',
      'Expenses are not kept for crypto accounts',
    ]);
  });

  it('a row that names an account is a duplicate only of a record on that account; a row that names none, of any', () => {
    const { services, account } = accountsSetup();
    account({ name: 'Gold' });
    account({ name: 'Silver' });
    const stored = services.expenses.import([
      HEADER,
      ['2026-03-10', '', '', 'Gold', '', '5', 'EUR'],
      ['2026-03-10', '', '', '', '', '6', 'EUR'],
    ]);
    expect(stored).toMatchObject({ imported: 2, failed: 0 });
    const result = services.expenses.import([
      HEADER,
      // Stored on Gold once: the row that names Gold is that record, and the row that names no account is one more.
      ['2026-03-10', '', '', 'Gold', '', '5', 'EUR'],
      ['2026-03-10', '', '', '', '', '5', 'EUR'],
      // Named on Silver: another record than the one on Gold and the one of Unknown.
      ['2026-03-10', '', '', 'Silver', '', '5', 'EUR'],
      ['2026-03-10', '', '', 'Silver', '', '6', 'EUR'],
      // Stored on Unknown: a row that names no account is that record.
      ['2026-03-10', '', '', '', '', '6', 'EUR'],
    ]);
    expect(result).toMatchObject({ imported: 3, duplicates: 2, failed: 0 });
    expect(result.duplicateRows.slice(1).map((row) => [row[3], row[5]])).toEqual([
      ['Gold', '5'],
      ['', '6'],
    ]);
  });

  it('a row that names no account is a duplicate of a record stored on an account', () => {
    const { services, account } = accountsSetup();
    account({ name: 'Gold' });
    services.expenses.import([HEADER, ['2026-03-10', '', '', 'Gold', '', '5', 'EUR']]);
    expect(services.expenses.import([HEADER, ['2026-03-10', '', '', '', '', '5', 'EUR']])).toMatchObject({
      imported: 0,
      duplicates: 1,
    });
  });
});
