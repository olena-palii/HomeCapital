import { describe, it, expect } from 'vitest';
import { unwrap } from '../helpers';
import { NOW } from '../rates/helpers';
import { HEADER, addAccount, addBank, importSteps, picked, row, setup, stepOf, stored } from './helpers';

describe('TransactionService.importStatement: steps', () => {
  it('two steps of one file are stored as one statement import', () => {
    const { services, mono, black } = setup();
    const result = importSteps(services, mono.id, black.id, [
      stepOf([HEADER, row({ original_amount: '-10' })], 'Money out'),
      stepOf([HEADER, row({ original_amount: '25', bank_description: 'Salary' })], 'Money in'),
    ]);
    expect(result.imported).toBe(2);
    expect(picked(services, ['original_amount', 'bank_description'])).toEqual([
      { original_amount: -10, bank_description: 'Coffee' },
      { original_amount: 25, bank_description: 'Salary' },
    ]);
    const imports = services.statementImports.list().items;
    expect(imports.map((item) => [item.id, item.created])).toEqual([[result.statement_import_id, 2]]);
  });

  it('the result counts imported, updated, changed, duplicates, and failed per step', () => {
    const { services, mono, black } = setup();
    const header = [...HEADER, 'bank_status'];
    const line = (values: Partial<Record<string, string>>, status = 'Done') => [...row(values), status];
    importSteps(services, mono.id, black.id, [
      stepOf([
        header,
        line({ bank_transaction_id: 'T1' }, 'Pending'),
        line({ bank_transaction_id: 'T2' }),
        line({ bank_transaction_id: 'T3' }),
      ]),
    ]);
    const result = importSteps(services, mono.id, black.id, [
      stepOf(
        [
          header,
          line({ bank_transaction_id: 'T1' }),
          line({ bank_transaction_id: 'T4' }),
          line({ bank_transaction_id: 'T5', original_amount: 'abc' }),
        ],
        'Cards',
      ),
      stepOf(
        [header, line({ bank_transaction_id: 'T2', original_amount: '11' }), line({ bank_transaction_id: 'T3' })],
        'Fees',
      ),
    ]);
    expect(result.steps).toEqual([
      { name: 'Cards', imported: 1, updated: 1, changed: 0, duplicates: 0, failed: 1 },
      { name: 'Fees', imported: 0, updated: 0, changed: 1, duplicates: 1, failed: 0 },
    ]);
    expect([result.imported, result.updated, result.changed, result.duplicates, result.failed]).toEqual([
      1, 1, 1, 1, 1,
    ]);
  });

  it('a row taken by two steps gives two transactions', () => {
    const { services, mono, black } = setup();
    const file = [
      ['Date', 'Id', 'Amount', 'Fee', 'Text'],
      ['2026-03-10', 'T1', '-100', '-2', 'Shares'],
    ];
    const result = importSteps(services, mono.id, black.id, [
      stepOf(file, 'Trades', {
        Date: 'date',
        Id: 'bank_transaction_id',
        Amount: 'original_amount',
        Text: 'bank_description',
      }),
      stepOf(file, 'Fees', {
        Date: 'date',
        Id: 'bank_transaction_id',
        Fee: 'original_amount',
        Text: 'bank_description',
      }),
    ]);
    expect(result.steps.map((step) => step.imported)).toEqual([1, 1]);
    expect(picked(services, ['bank_transaction_id', 'original_amount'])).toEqual([
      { bank_transaction_id: 'T1', original_amount: -100 },
      { bank_transaction_id: 'T1', original_amount: -2 },
    ]);
  });

  it('rows of one call are never duplicates of each other, in one step or across steps', () => {
    const { services, mono, black } = setup();
    const result = importSteps(services, mono.id, black.id, [
      stepOf([HEADER, row(), row()], 'Cards'),
      stepOf([HEADER, row()], 'Again'),
      stepOf([HEADER, row({ bank_transaction_id: 'T1' })], 'With id'),
      stepOf([HEADER, row({ bank_transaction_id: 'T1' })], 'With id again'),
    ]);
    expect(result.steps.map((step) => [step.imported, step.duplicates, step.updated, step.changed])).toEqual([
      [2, 0, 0, 0],
      [1, 0, 0, 0],
      [1, 0, 0, 0],
      [1, 0, 0, 0],
    ]);
    expect(stored(services)).toHaveLength(5);
  });

  it('a row of a second import that repeats a stored one is a duplicate in its step', () => {
    const { services, mono, black } = setup();
    const steps = [
      stepOf([HEADER, row({ original_amount: '-10' })], 'Money out'),
      stepOf([HEADER, row({ original_amount: '25', bank_transaction_id: 'T1' })], 'Money in'),
    ];
    importSteps(services, mono.id, black.id, steps);
    const again = importSteps(services, mono.id, black.id, [
      steps[0],
      stepOf(
        [HEADER, row({ original_amount: '25', bank_transaction_id: 'T1' }), row({ original_amount: '7' })],
        'Money in',
      ),
    ]);
    expect(again.steps.map((step) => [step.name, step.imported, step.duplicates])).toEqual([
      ['Money out', 0, 1],
      ['Money in', 1, 1],
    ]);
    expect(again.duplicateRows).toEqual([
      HEADER,
      row({ original_amount: '-10' }),
      row({ original_amount: '25', bank_transaction_id: 'T1' }),
    ]);
  });

  it('the account a step sets wins over the account of the file', () => {
    const { services, mono, black, main } = setup();
    const set = [...HEADER, 'account_id'];
    importSteps(services, mono.id, black.id, [
      stepOf([set, [...row({ bank_description: 'Savings' }), String(main.id)]], 'Savings'),
      stepOf([HEADER, row()], 'Cards'),
    ]);
    expect(picked(services, ['bank_description', 'account_id'])).toEqual([
      { bank_description: 'Savings', account_id: main.id },
      { bank_description: 'Coffee', account_id: black.id },
    ]);
  });

  it('the account number of a row wins over the account of the file', () => {
    const { services, mono, black, main } = setup();
    const numbered = [...HEADER, 'account_number'];
    importSteps(services, mono.id, black.id, [
      stepOf([numbered, [...row({ bank_description: 'Main' }), '**** 5678'], [...row(), '']], 'Cards'),
    ]);
    expect(picked(services, ['bank_description', 'account_id'])).toEqual([
      { bank_description: 'Main', account_id: main.id },
      { bank_description: 'Coffee', account_id: black.id },
    ]);
  });

  it('a row with no account from its step, its number, or the file fails with Account is required', () => {
    const { services, mono } = setup();
    const numbered = [...HEADER, 'account_number'];
    const result = importSteps(services, mono.id, undefined, [
      stepOf([numbered, [...row(), '**** 1234'], [...row({ bank_description: 'Tea' }), '']], 'Cards'),
      stepOf([HEADER, row({ bank_description: 'Fee' })], 'Fees'),
    ]);
    expect(result.steps.map((step) => [step.imported, step.failed])).toEqual([
      [1, 1],
      [0, 1],
    ]);
    expect(result.failedRows.slice(1).map((cells) => [cells[3], cells[cells.length - 1]])).toEqual([
      ['Tea', 'Account is required'],
      ['Fee', 'Account is required'],
    ]);
  });

  it('an account a step sets has to be of the institution', () => {
    const { services, mono, black } = setup();
    const privat = addBank(services, 'Privatbank');
    const gold = addAccount(services, { institution_id: privat.id, name: 'Gold' });
    const set = [...HEADER, 'account_id'];
    const result = services.transactions.importStatement(
      [stepOf([HEADER, row()], 'Cards'), stepOf([set, [...row(), String(gold.id)]], 'Gold')],
      { institution_id: mono.id, account_id: black.id, file_name: 'statement.csv' },
    );
    expect(result).toEqual({
      ok: false,
      issues: [{ field: 'account_id', message: 'Account is not of the institution' }],
    });
    expect(stored(services)).toEqual([]);
  });

  it('a step that sets an account that no longer exists fails the import and names the step', () => {
    const { services, mono, black } = setup();
    const set = [...HEADER, 'account_id'];
    const result = services.transactions.importStatement(
      [stepOf([HEADER, row()], 'Cards'), stepOf([set, [...row(), '999']], 'EUR card')],
      { institution_id: mono.id, account_id: black.id, file_name: 'statement.csv' },
    );
    expect(result).toEqual({
      ok: false,
      issues: [{ field: 'account_id', message: 'Step "EUR card": the account no longer exists' }],
    });
    expect(stored(services)).toEqual([]);
  });

  it('a failed step stores nothing of any step', () => {
    const { services, mono, black } = setup();
    const result = services.transactions.importStatement(
      [stepOf([HEADER, row({ date: '2026-02-10' })], 'Cards'), stepOf([HEADER, row({ date: '2026-03-02' })], 'Fees')],
      { institution_id: mono.id, account_id: black.id, file_name: 'statement.csv', period: { to: '2026-02-28' } },
    );
    expect(result).toEqual({
      ok: false,
      issues: [{ field: 'period', message: 'Period must include every transaction of the file' }],
    });
    expect(stored(services)).toEqual([]);
    expect(services.statementImports.list().total).toBe(0);
  });

  it('format_id sets the last use of the format', () => {
    const { services, mono, black } = setup();
    const format = unwrap(
      services.statementFormats.create({
        name: 'Card',
        institution_id: mono.id,
        account: String(black.id),
        header: HEADER,
        steps: [
          {
            name: 'Cards',
            filters: [],
            columns: { date: 'date', original_amount: 'original_amount' },
            fixed: {},
            sign: 'as-is',
          },
        ],
      }),
    );
    importSteps(services, mono.id, black.id, [stepOf([HEADER, row()], 'Cards')], { format_id: format.id });
    expect(services.statementFormats.get(format.id)?.last_used_at).toBe(Math.floor(NOW.getTime() / 1000));
  });
});
