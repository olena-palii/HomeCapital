import { describe, it, expect } from 'vitest';
import { accountsSetup, unwrap } from './helpers';

const HEADER = ['date', 'institution', 'account', 'account_number', 'original_amount', 'original_currency'];
const COLUMNS = [...HEADER] as never[];

describe('the account of a record in files', () => {
  it('files of records read and write Institution, Account Name, and Account Number', () => {
    const { services, expense, account } = accountsSetup();
    const black = account({ name: 'Black', account_number: '26201234' });
    // Of the same name: the number tells them apart, the IBAN when there is no account number.
    const other = account({ name: 'Black', iban: 'UA44 1234 5600 0000 0012 3456 0005' });
    expense({ account_id: black.id, original_amount: 7 });
    expense({ original_amount: 9 });
    expense({ account_id: other.id, original_amount: 11 });
    const file = unwrap(services.expenses.export({ sortBy: 'id', sortOrder: 'asc' }, COLUMNS));
    expect(file).toEqual([
      HEADER,
      ['2026-03-10', 'Oschadbank', 'Black', '26201234', '7', 'EUR'],
      ['2026-03-10', '', '', '', '9', 'EUR'],
      ['2026-03-10', 'Oschadbank', 'Black', 'UA44 1234 5600 0000 0012 3456 0005', '11', 'EUR'],
    ]);
    unwrap(services.expenses.batchDelete({}));
    expect(services.expenses.import(file)).toMatchObject({ imported: 3, failed: 0 });
    expect(
      services.expenses.list({ sortBy: 'original_amount', sortOrder: 'asc' }).items.map((row) => row.account_id),
    ).toEqual([black.id, null, other.id]);
  });

  it('a row without any part of an account is stored with Unknown; an account not found, or several, fail the row', () => {
    const { services, account } = accountsSetup();
    account({ name: 'Black', account_number: '26201111' });
    account({ name: 'Black', account_number: '26202222' });
    const result = services.expenses.import([
      HEADER,
      ['2026-03-10', '', '', '', '1', 'EUR'],
      ['2026-03-10', 'Oschadbank', 'Blak', '', '2', 'EUR'],
      ['2026-03-10', '', 'Black', '', '3', 'EUR'],
      ['2026-03-10', '', '', '2222', '4', 'EUR'],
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

  it('a row in another currency than its account fails with the reason', () => {
    const { services, account } = accountsSetup();
    account({ name: 'Hryvnia', currency: 'UAH' });
    const result = services.expenses.import([
      HEADER,
      ['2026-03-10', '', 'Hryvnia', '', '1', 'EUR'],
      ['2026-03-10', '', 'Hryvnia', '', '3', 'UAH'],
    ]);
    expect(result).toMatchObject({ imported: 1, failed: 1 });
    expect(result.failedRows.slice(1).map((row) => row[row.length - 1])).toEqual(['UAH Account is selected']);
  });

  it('a row that names an account is a duplicate only of a record on that account; a row that names none, of any', () => {
    const { services, account } = accountsSetup();
    account({ name: 'Gold' });
    account({ name: 'Silver' });
    const stored = services.expenses.import([
      HEADER,
      ['2026-03-10', '', 'Gold', '', '5', 'EUR'],
      ['2026-03-10', '', '', '', '6', 'EUR'],
    ]);
    expect(stored).toMatchObject({ imported: 2, failed: 0 });
    const result = services.expenses.import([
      HEADER,
      // Stored on Gold once: the row that names Gold is that record, and the row that names no account is one more.
      ['2026-03-10', '', 'Gold', '', '5', 'EUR'],
      ['2026-03-10', '', '', '', '5', 'EUR'],
      // Named on Silver: another record than the one on Gold and the one of Unknown.
      ['2026-03-10', '', 'Silver', '', '5', 'EUR'],
      ['2026-03-10', '', 'Silver', '', '6', 'EUR'],
      // Stored on Unknown: a row that names no account is that record.
      ['2026-03-10', '', '', '', '6', 'EUR'],
    ]);
    expect(result).toMatchObject({ imported: 3, duplicates: 2, failed: 0 });
    expect(result.duplicateRows.slice(1).map((row) => [row[2], row[4]])).toEqual([
      ['Gold', '5'],
      ['', '6'],
    ]);
  });

  it('a row that names no account is a duplicate of a record stored on an account', () => {
    const { services, account } = accountsSetup();
    account({ name: 'Gold' });
    services.expenses.import([HEADER, ['2026-03-10', '', 'Gold', '', '5', 'EUR']]);
    expect(services.expenses.import([HEADER, ['2026-03-10', '', '', '', '5', 'EUR']])).toMatchObject({
      imported: 0,
      duplicates: 1,
    });
  });
});
