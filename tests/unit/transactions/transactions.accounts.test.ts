import { describe, it, expect } from 'vitest';
import { addAccount, importInto, oneStep, picked, setup } from './helpers';

const HEADER = ['date', 'account_number', 'original_amount', 'original_currency'];
/** A row of 10 in a currency on 2026-03-10 of the account this number names. */
const line = (number: string, currency = 'EUR', date = '2026-03-10') => [date, number, '10', currency];

describe('TransactionService.importStatement: the accounts of a file', () => {
  it('puts each row on the account of the institution whose last four digits end its number', () => {
    const { services, mono, black, main } = setup();
    const result = importInto(services, mono.id, undefined, [
      HEADER,
      line('**** 1234'),
      line('U***1234'),
      line('UA213223130000026007233561234'),
      line('5678', 'USD'),
    ]);
    expect([result.imported, result.failed, result.accountsCreated]).toEqual([4, 0, 0]);
    expect(picked(services, ['account_id'])).toEqual([
      { account_id: black.id },
      { account_id: black.id },
      { account_id: black.id },
      { account_id: main.id },
    ]);
  });

  it('a number with fewer than four digits, or one two accounts share, fails its row', () => {
    const { services, mono } = setup();
    addAccount(services, { institution_id: mono.id, name: 'White', last_four: '5678' });
    const result = importInto(services, mono.id, undefined, [HEADER, line('123'), line('**** 5678')]);
    expect([result.imported, result.failed]).toEqual([0, 2]);
    expect(result.failedRows.map((cells) => cells[cells.length - 1])).toEqual([
      'Error',
      'Account number needs four digits',
      'Several accounts end with 5678',
    ]);
  });

  it('numbers no account has are reported, and nothing is stored', () => {
    const { services, mono } = setup();
    const result = importInto(
      services,
      mono.id,
      undefined,
      [
        ['Card', 'date', 'original_amount', 'original_currency'],
        ['**** 9999', '2026-03-10', '1', 'EUR'],
        ['1234', '2026-03-10', '1', 'EUR'],
        ['UA..8888', '2026-03-11', '1', 'EUR'],
        ['**** 9999', '2026-03-12', '1', 'EUR'],
      ],
      {
        columns: {
          Card: 'account_number',
          date: 'date',
          original_amount: 'original_amount',
          original_currency: 'original_currency',
        },
      },
    );
    expect(result.unknownAccounts).toEqual({ column: 'Card', values: ['**** 9999', 'UA..8888'] });
    expect([result.imported, result.duplicates, result.failed, result.updated, result.changed]).toEqual([
      0, 0, 0, 0, 0,
    ]);
    expect(picked(services, ['account_id'])).toEqual([]);
    expect(services.statementImports.list().total).toBe(0);
    expect(services.accounts.list().total).toBe(2);
  });

  it('with create, adds an Imported account per number with the currency its rows share', () => {
    const { services, mono } = setup();
    const result = importInto(
      services,
      mono.id,
      undefined,
      [HEADER, line('**** 9999', 'USD'), line('9999', 'USD'), line('**** 8888', 'USD'), line('8888', 'EUR')],
      { unknownAccounts: 'create' },
    );
    expect([result.imported, result.failed, result.accountsCreated]).toEqual([4, 0, 2]);
    const created = services.accounts
      .choices()
      .filter((account) => account.name === 'Imported')
      .map(({ name, last_four, type, status, currency, institution_id, origin }) => ({
        name,
        last_four,
        type,
        status,
        currency,
        institution_id,
        origin,
      }));
    expect(created).toEqual([
      {
        name: 'Imported',
        last_four: '8888',
        type: 'account',
        status: 'active',
        currency: null,
        institution_id: mono.id,
        origin: 'imported',
      },
      {
        name: 'Imported',
        last_four: '9999',
        type: 'account',
        status: 'active',
        currency: 'USD',
        institution_id: mono.id,
        origin: 'imported',
      },
    ]);
    const ids = new Map(services.accounts.choices().map((account) => [account.last_four, account.id]));
    expect(picked(services, ['account_id'])).toEqual([
      { account_id: ids.get('9999') },
      { account_id: ids.get('9999') },
      { account_id: ids.get('8888') },
      { account_id: ids.get('8888') },
    ]);
  });

  it('an import that fails after creating accounts keeps neither the accounts nor the transactions', () => {
    const { services, mono } = setup();
    const result = services.transactions.importStatement(
      oneStep([HEADER, line('**** 9999'), line('1234', 'EUR', '2026-03-12')]),
      {
        institution_id: mono.id,
        file_name: 'statement.csv',
        unknownAccounts: 'create',
        period: { to: '2026-03-11' },
      },
    );
    expect(result.ok ? 'ok' : result.issues).toEqual([
      { field: 'period', message: 'Period must include every transaction of the file' },
    ]);
    expect(services.accounts.list().total).toBe(2);
    expect(picked(services, ['account_id'])).toEqual([]);
  });

  it('with create, makes no account for a number whose rows all fail', () => {
    const { services, mono } = setup();
    const result = importInto(
      services,
      mono.id,
      undefined,
      [HEADER, line('**** 9999'), ['2026-03-10', '**** 8888', 'abc', 'EUR']],
      { unknownAccounts: 'create' },
    );
    expect([result.imported, result.failed, result.accountsCreated]).toEqual([1, 1, 1]);
    expect(
      services.accounts
        .choices()
        .map((account) => account.last_four)
        .sort(),
    ).toEqual(['1234', '5678', '9999']);
  });

  it('a cell names the account that has it as an identifier, ignoring case and spaces', () => {
    const { services, mono, black } = setup();
    const wallet = addAccount(services, {
      institution_id: mono.id,
      name: 'Wallet',
      identifiers: ['E-Money', 'UA21 3223 1300'],
    });
    const result = importInto(services, mono.id, undefined, [
      HEADER,
      line(' e-money '),
      line('UA2132231300'),
      line('**** 1234'),
    ]);
    expect([result.imported, result.failed, result.accountsCreated]).toEqual([3, 0, 0]);
    expect(picked(services, ['account_id'])).toEqual([
      { account_id: wallet.id },
      { account_id: wallet.id },
      { account_id: black.id },
    ]);
  });

  it('an identifier of four digits names the account when it ends the digits of the cell', () => {
    const { services, mono } = setup();
    const savings = addAccount(services, { institution_id: mono.id, name: 'Savings', identifiers: ['9012'] });
    const result = importInto(services, mono.id, undefined, [HEADER, line('5375 4141 0000 9012'), line('E-9012')]);
    expect([result.imported, result.failed]).toEqual([2, 0]);
    expect(picked(services, ['account_id'])).toEqual([{ account_id: savings.id }, { account_id: savings.id }]);
  });

  it('an account created for an unknown value gets the value as its identifier', () => {
    const { services, mono } = setup();
    const result = importInto(services, mono.id, undefined, [HEADER, line('**** 9999'), line('9999')], {
      unknownAccounts: 'create',
    });
    expect(result.accountsCreated).toBe(1);
    const created = services.accounts.choices().find((account) => account.last_four === '9999');
    expect(created?.identifiers).toEqual(['9999', '**** 9999']);
  });
});
