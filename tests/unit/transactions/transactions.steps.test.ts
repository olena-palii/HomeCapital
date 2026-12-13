import { describe, it, expect } from 'vitest';
import { unwrap } from '../helpers';
import { NOW } from '../rates/helpers';
import { HEADER, addAccount, errorOf, importSteps, picked, row, setup, stepOf, stored } from './helpers';
import type { Services } from './helpers';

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

describe('TransactionService.importStatement: the other side of a row', () => {
  /** A header with the account a step sets. */
  const SET = [...HEADER, 'account_id'];
  /** An institution of a kind with an account in every currency. */
  const addSide = (services: Services, name: string, kind: 'bank' | 'broker' | 'exchange') => {
    const institution = unwrap(
      services.institutions.create({ name, kind, ...(kind === 'broker' ? { code: 'BRK' } : {}) }),
    );
    return addAccount(services, { institution_id: institution.id, name: 'Main' });
  };
  /** Two steps that take the same rows: as the bank has them, and with the opposite sign on another account. */
  const bothSides = (accountId: number, amounts: number[]) => {
    const rowOf = (amount: number) =>
      row({ original_amount: String(amount), bank_description: `P2P ${Math.abs(amount)}` });
    return [
      stepOf([HEADER, ...amounts.map(rowOf)], 'Transactions'),
      stepOf([SET, ...amounts.map((amount) => [...rowOf(-amount), String(accountId)])], 'P2P to exchange'),
    ];
  };

  it('a step that sets an account of a crypto exchange writes the other side of each row of a bank file on it, with the sign the step gives', () => {
    const { services, mono, black } = setup();
    const binance = addSide(services, 'Binance', 'exchange');
    const result = importSteps(services, mono.id, black.id, bothSides(binance.id, [-200, 50]));
    expect(result.steps.map((step) => [step.name, step.imported])).toEqual([
      ['Transactions', 2],
      ['P2P to exchange', 2],
    ]);
    expect(picked(services, ['account_id', 'original_amount'])).toEqual([
      { account_id: black.id, original_amount: -200 },
      { account_id: black.id, original_amount: 50 },
      { account_id: binance.id, original_amount: 200 },
      { account_id: binance.id, original_amount: -50 },
    ]);
  });

  it('a step may set an account of Cash', () => {
    const { services, mono, black } = setup();
    const wallet = addAccount(services);
    importSteps(services, mono.id, black.id, bothSides(wallet.id, [-200]));
    expect(picked(services, ['account_id', 'original_amount'])).toEqual([
      { account_id: black.id, original_amount: -200 },
      { account_id: wallet.id, original_amount: 200 },
    ]);
  });

  it('a step that sets an account of another bank or of a broker rejects the import with Account must be of the institution, Cash, or a crypto exchange, and stores nothing', () => {
    const { services, mono, black } = setup();
    for (const account of [addSide(services, 'Privatbank', 'bank'), addSide(services, 'Broker', 'broker')]) {
      const result = services.transactions.importStatement(bothSides(account.id, [-200]), {
        institution_id: mono.id,
        account_id: black.id,
        file_name: 'statement.csv',
      });
      expect(result).toEqual({
        ok: false,
        issues: [{ field: 'account_id', message: 'Account must be of the institution, Cash, or a crypto exchange' }],
      });
    }
    expect(stored(services)).toEqual([]);
  });

  it('the account of the file has to be of the institution, also when it is of Cash or of a crypto exchange', () => {
    const { services, mono } = setup();
    for (const account of [addAccount(services), addSide(services, 'Binance', 'exchange')]) {
      const result = services.transactions.importStatement([stepOf([HEADER, row()])], {
        institution_id: mono.id,
        account_id: account.id,
        file_name: 'statement.csv',
      });
      expect(result).toEqual({
        ok: false,
        issues: [{ field: 'account_id', message: 'Account is not of the institution' }],
      });
    }
    expect(stored(services)).toEqual([]);
  });

  it('a file imported again adds no second other side: its rows are duplicates on both accounts', () => {
    const { services, mono, black } = setup();
    const binance = addSide(services, 'Binance', 'exchange');
    importSteps(services, mono.id, black.id, bothSides(binance.id, [-200, 50]));
    const again = importSteps(services, mono.id, black.id, bothSides(binance.id, [-200, 50]));
    expect(again.steps.map((step) => [step.imported, step.duplicates])).toEqual([
      [0, 2],
      [0, 2],
    ]);
    expect(stored(services)).toHaveLength(4);
  });
});

describe('TransactionService.importStatement: amount includes commission', () => {
  /** A file of a card: the amount with the commission in it, and the commission on its own. */
  const COLUMNS = { Date: 'date', Amount: 'original_amount', Commission: 'bank_commission_amount' };
  const HEAD = ['Date', 'Amount', 'Commission'];

  /** A step of the card file whose amount includes the commission. */
  const included = (rows: string[][], name = 'Card') => ({
    ...stepOf([HEAD, ...rows], name, COLUMNS),
    amount_includes_commission: true,
  });

  it('a step whose amount includes the commission stores the amount without it and keeps the commission as written', () => {
    const { services, mono, black } = setup();
    importSteps(services, mono.id, black.id, [
      included([
        ['2026-03-10', '-1010', '10'],
        ['2026-03-11', '-3000.25', '-0.25'],
      ]),
    ]);
    expect(picked(services, ['original_amount', 'bank_commission_amount'])).toEqual([
      { original_amount: -1000, bank_commission_amount: 10 },
      { original_amount: -3000, bank_commission_amount: -0.25 },
    ]);
  });

  it('money in with a commission held back is stored with the commission added back', () => {
    const { services, mono, black } = setup();
    importSteps(services, mono.id, black.id, [included([['2026-03-10', '990', '10']])]);
    expect(picked(services, ['original_amount'])).toEqual([{ original_amount: 1000 }]);
  });

  it('a row with a blank, dash, or zero commission keeps its amount', () => {
    const { services, mono, black } = setup();
    importSteps(services, mono.id, black.id, [
      included([
        ['2026-03-10', '-25', ''],
        ['2026-03-11', '-26', '-'],
        ['2026-03-12', '-27', '0'],
      ]),
    ]);
    expect(picked(services, ['original_amount'])).toEqual([
      { original_amount: -25 },
      { original_amount: -26 },
      { original_amount: -27 },
    ]);
  });

  it('a commission read in the number format of the file, with the currency of the row, is taken out without a float error', () => {
    const { services, mono, main } = setup();
    const columns = { ...COLUMNS, Currency: 'original_currency' };
    importSteps(services, mono.id, main.id, [
      {
        ...stepOf(
          [
            [...HEAD, 'Currency'],
            ['2026-03-10', '-1 010,00', '10,00 UAH', 'UAH'],
            ['2026-03-11', '-1,10', '0,20', 'UAH'],
          ],
          'Card',
          columns,
        ),
        amount_includes_commission: true,
      },
    ]);
    expect(picked(services, ['original_amount', 'bank_commission_amount', 'bank_commission_currency'])).toEqual([
      { original_amount: -1000, bank_commission_amount: 10, bank_commission_currency: 'UAH' },
      { original_amount: -0.9, bank_commission_amount: 0.2, bank_commission_currency: null },
    ]);
  });

  it('a commission in another currency than the row, by its cell or its currency column, fails the row', () => {
    const { services, mono, black } = setup();
    const result = importSteps(services, mono.id, black.id, [
      {
        ...stepOf(
          [
            [...HEAD, 'Commission Currency'],
            ['2026-03-10', '-1010', '3.00 USD', ''],
            ['2026-03-11', '-1010', '3.00', 'USD'],
            ['2026-03-12', '-1010', '10', 'EUR'],
          ],
          'Card',
          { ...COLUMNS, 'Commission Currency': 'bank_commission_currency' },
        ),
        amount_includes_commission: true,
      },
    ]);
    expect(result.failed).toBe(2);
    expect([errorOf(result.failedRows, 1), errorOf(result.failedRows, 2)]).toEqual([
      'Commission in USD cannot be taken out of an amount in EUR',
      'Commission in USD cannot be taken out of an amount in EUR',
    ]);
    expect(picked(services, ['original_amount'])).toEqual([{ original_amount: -1000 }]);
  });

  it('a zero commission in another currency than the row keeps the amount of the row', () => {
    const { services, mono, black } = setup();
    const result = importSteps(services, mono.id, black.id, [
      {
        ...stepOf(
          [
            [...HEAD, 'Commission Currency'],
            ['2026-03-10', '-25', '0.00 USD', ''],
            ['2026-03-11', '-26', '0', 'USD'],
          ],
          'Card',
          { ...COLUMNS, 'Commission Currency': 'bank_commission_currency' },
        ),
        amount_includes_commission: true,
      },
    ]);
    expect(result.failed).toBe(0);
    expect(picked(services, ['original_amount'])).toEqual([{ original_amount: -25 }, { original_amount: -26 }]);
  });

  it('a step without the flag stores the amount as written next to its commission, in the same call as one with it', () => {
    const { services, mono, black } = setup();
    const file: string[][] = [['2026-03-10', '-1010', '10']];
    importSteps(services, mono.id, black.id, [included(file, 'Card'), stepOf([HEAD, ...file], 'As written', COLUMNS)]);
    expect(picked(services, ['original_amount', 'bank_commission_amount'])).toEqual([
      { original_amount: -1000, bank_commission_amount: 10 },
      { original_amount: -1010, bank_commission_amount: 10 },
    ]);
  });
});

describe('TransactionService.importStatement: the commission paid by the other side', () => {
  const COLUMNS = {
    Date: 'date',
    Amount: 'original_amount',
    Commission: 'bank_commission_amount',
    Currency: 'bank_commission_currency',
    Type: 'bank_commission_type',
    About: 'bank_commission_description',
  };
  const HEAD = Object.keys(COLUMNS);
  const COMMISSION = ['bank_commission_amount', 'bank_commission_currency', 'bank_commission_type'];

  /** A step whose amount includes the commission, paid by the other side; a row is an amount and commission cells. */
  const other = (...rows: string[][]) => ({
    ...stepOf([HEAD, ...rows.map((cells) => HEAD.map((_, i) => ['2026-03-10', ...cells][i] ?? ''))], 'Cash', COLUMNS),
    amount_includes_commission: true,
    commission_paid_by: 'other-side' as const,
  });

  it('is taken off the amount without its sign and is not stored', () => {
    const { services, mono, black } = setup();
    importSteps(services, mono.id, black.id, [
      other(['2010', '10', 'EUR', 'OUR', 'ATM fee'], ['2010', '-10'], ['-990', '10'], ['1.1', '0.2']),
    ]);
    expect(picked(services, ['original_amount'])).toEqual(
      [2000, 2000, -1000, 0.9].map((amount) => ({ original_amount: amount })),
    );
    expect(picked(services, [...COMMISSION, 'bank_commission_description'])[0]).toEqual({
      bank_commission_amount: null,
      bank_commission_currency: null,
      bank_commission_type: null,
      bank_commission_description: null,
    });
  });

  it('this account, named or left out, adds the commission to the amount and keeps it', () => {
    const { services, mono, black } = setup();
    const { commission_paid_by: payer, ...leftOut } = other(['-2010', '10'], ['45152.94', '100.76']);
    void payer;
    importSteps(services, mono.id, black.id, [leftOut, { ...leftOut, commission_paid_by: 'this-account' }]);
    const both = [
      { original_amount: -2000, bank_commission_amount: 10 },
      { original_amount: 45253.7, bank_commission_amount: 100.76 },
    ];
    expect(picked(services, ['original_amount', 'bank_commission_amount'])).toEqual([...both, ...both]);
  });

  it('a blank, dash, or zero commission keeps the amount, one that is not a number fails the row', () => {
    const { services, mono, black } = setup();
    const result = importSteps(services, mono.id, black.id, [
      other(['25', ''], ['26', '-'], ['27', '0'], ['28', 'n/a']),
    ]);
    expect(picked(services, ['original_amount'])).toEqual([25, 26, 27].map((amount) => ({ original_amount: amount })));
    expect(result.failed).toBe(1);
  });

  it('a commission in another currency than the row fails it', () => {
    const { services, mono, black } = setup();
    const result = importSteps(services, mono.id, black.id, [other(['5', '10 USD'], ['2010', '10', 'USD'])]);
    const message = 'Commission in USD cannot be taken out of an amount in EUR';
    expect([errorOf(result.failedRows, 1), errorOf(result.failedRows, 2)]).toEqual([message, message]);
    expect(stored(services)).toEqual([]);
  });

  it('a commission larger than the amount fails the row, and one as large leaves an amount of 0', () => {
    const { services, mono, black } = setup();
    const result = importSteps(services, mono.id, black.id, [other(['5', '-10'], ['0', '10'], ['10', '10'])]);
    expect([errorOf(result.failedRows, 1), errorOf(result.failedRows, 2)]).toEqual([
      'Commission of 10 is larger than the amount of 5',
      'Commission of 10 is larger than the amount of 0',
    ]);
    expect(picked(services, ['original_amount'])).toEqual([{ original_amount: 0 }]);
  });

  it('a commission larger than the amount on this account is added as it was', () => {
    const { services, mono, black } = setup();
    const step = { ...other(['-5', '10']), commission_paid_by: undefined };
    expect(importSteps(services, mono.id, black.id, [step]).failed).toBe(0);
    expect(picked(services, ['original_amount'])).toEqual([{ original_amount: 5 }]);
  });

  it('another value rejects the import, and nothing is stored', () => {
    const { services, mono, black } = setup();
    const step = { ...other(['2010', '10']), commission_paid_by: 'nobody' as 'other-side' };
    expect(
      services.transactions.importStatement([step], {
        institution_id: mono.id,
        account_id: black.id,
        file_name: 'statement.csv',
      }),
    ).toEqual({
      ok: false,
      issues: [{ field: 'steps', message: 'Step "Cash": Commission paid by must be This account or The other side' }],
    });
    expect(stored(services)).toEqual([]);
  });

  it('a row imported again is a duplicate', () => {
    const { services, mono, black } = setup();
    importSteps(services, mono.id, black.id, [other(['2010', '10'])]);
    expect(importSteps(services, mono.id, black.id, [other(['2010', '10'])]).duplicates).toBe(1);
  });
});

describe('TransactionService.importStatement: the row of a statement', () => {
  it('two transactions made by two steps from one row of a file keep the same row number, and those of two rows keep two', () => {
    const { services, mono, black } = setup();
    const file = [
      ['Date', 'Id', 'Amount', 'Fee', 'Text'],
      ['2026-03-10', 'T1', '-100', '-2', 'Shares'],
      ['2026-03-11', 'T2', '-50', '-1', 'Bonds'],
    ];
    const columns = (amount: string) => ({
      Date: 'date',
      Id: 'bank_transaction_id',
      [amount]: 'original_amount',
      Text: 'bank_description',
    });
    importSteps(services, mono.id, black.id, [
      stepOf(file, 'Trades', columns('Amount')),
      { ...stepOf([file[0], file[2]], 'Fees', columns('Fee')), positions: [2] },
    ]);
    const rowOf = (id: number) => services.statements.historyOf(id)[0].row;

    expect(
      services.transactions
        .list({ size: 10, sortBy: 'id', sortOrder: 'asc' })
        .items.map((transaction) => [transaction.original_amount, rowOf(transaction.id)]),
    ).toEqual([
      [-100, 1],
      [-50, 2],
      [-1, 2],
    ]);
  });

  it('a transaction a later statement reads again keeps the row of each statement', () => {
    const { services, mono, black } = setup();
    const header = [...HEADER, 'bank_status'];
    importSteps(services, mono.id, black.id, [stepOf([header, [...row({ bank_transaction_id: 'T1' }), 'Pending']])]);
    importSteps(services, mono.id, black.id, [
      stepOf([
        header,
        [...row({ bank_transaction_id: 'T0', original_amount: '5' }), 'Done'],
        [...row({ bank_transaction_id: 'T1' }), 'Done'],
      ]),
    ]);
    const [stored] = services.transactions.list({ size: 10, sortBy: 'id', sortOrder: 'asc' }).items;

    expect(services.statements.historyOf(stored.id).map(({ operation, row: own }) => [operation, own])).toEqual([
      ['updated', 2],
      ['created', 1],
    ]);
  });
});

describe('TransactionService.importStatement: a step that reads quantities', () => {
  /** A step of trades: each row has its description, its asset, and its quantity; `keys` are the two columns it reads. */
  const trades = (rows: [string, string, string][], keys = ['bank_asset', 'bank_quantity']) => {
    const header = [...HEADER, 'Asset', 'Quantity'];
    return stepOf(
      [header, ...rows.map(([text, ...values]) => [...row({ bank_description: text }), ...values])],
      'Trades',
      { ...Object.fromEntries(HEADER.map((key) => [key, key])), Asset: keys[0], Quantity: keys[1] },
    );
  };
  const STORED = ['bank_description', 'bank_asset', 'bank_quantity'];

  it('a row of a step that reads quantities fails with Quantity is required when its quantity is empty and with Quantity cannot be 0 when it is 0, and the other rows are stored', () => {
    const { services, mono, black } = setup();

    const result = importSteps(services, mono.id, black.id, [
      trades([
        ['Good', 'VWCE', '10'],
        ['Empty', 'VWCE', ''],
        ['Dash', '', '-'],
        ['Word', 'VWCE', 'ten'],
        ['Zero', 'VWCE', '0.00'],
      ]),
    ]);

    expect([result.imported, result.failed]).toEqual([1, 4]);
    expect(errorOf(result.failedRows, 1)).toBe('Quantity is required');
    expect(errorOf(result.failedRows, 2)).toBe('Quantity is required');
    expect(errorOf(result.failedRows, 3)).toBe('Invalid bank_quantity: ten. Cannot recognize the number format');
    expect(errorOf(result.failedRows, 4)).toBe('Quantity cannot be 0');
    expect(picked(services, STORED)).toEqual([{ bank_description: 'Good', bank_asset: 'VWCE', bank_quantity: 10 }]);
  });

  it('a row with a quantity and no asset fails with Asset is required, also when the step does not read the asset', () => {
    const { services, mono, black } = setup();

    const read = importSteps(services, mono.id, black.id, [trades([['No asset', '', '10']])]);
    const unread = importSteps(services, mono.id, black.id, [
      trades([['Not read', 'VWCE', '10']], ['', 'bank_quantity']),
    ]);

    expect(errorOf(read.failedRows, 1)).toBe('Asset is required');
    expect(errorOf(unread.failedRows, 1)).toBe('Asset is required');
    expect(stored(services)).toEqual([]);
  });

  it('a step that does not read quantities stores its rows with or without an asset', () => {
    const { services, mono, black } = setup();

    const result = importSteps(services, mono.id, black.id, [
      trades([['Bought', 'VWCE', '10']]),
      trades(
        [
          ['Dividend', 'VWCE', '10'],
          ['Deposit', '', ''],
        ],
        ['bank_asset', ''],
      ),
    ]);

    expect([result.imported, result.failed]).toEqual([3, 0]);
    expect(picked(services, STORED)).toEqual([
      { bank_description: 'Bought', bank_asset: 'VWCE', bank_quantity: 10 },
      { bank_description: 'Dividend', bank_asset: 'VWCE', bank_quantity: null },
      { bank_description: 'Deposit', bank_asset: null, bank_quantity: null },
    ]);
  });
});
