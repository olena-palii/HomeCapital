import { describe, it, expect } from 'vitest';
import { unwrap } from '../helpers';
import {
  HEADER,
  addAccount,
  addRate,
  importInto,
  importSteps,
  picked,
  row,
  setup,
  stepOf,
} from '../transactions/helpers';
import type { Services } from '../transactions/helpers';
import { linksSetup } from '../transaction-links/helpers';

const HEADER_WITH_STATUS_AND_CATEGORY = [...HEADER, 'bank_status', 'bank_category'];
const full = (values: Partial<Record<string, string>> = {}) => [
  ...row(values),
  values.bank_status ?? 'Done',
  values.bank_category ?? '',
];

function importRowsIntoBlack(
  services: Services,
  ids: { mono: number; black: number },
  rows: string[][],
  header = HEADER_WITH_STATUS_AND_CATEGORY,
): number {
  return importInto(services, ids.mono, ids.black, [header, ...rows]).statement_import_id as number;
}

function deleteImportsAndCount(services: Services, ids: number[]) {
  const { created, undone, kept } = unwrap(services.statementImports.batchDelete(ids));
  return { created, undone, kept };
}

describe('StatementImportService.batchDelete: the undo of an import', () => {
  it('deleting an import deletes the transactions it created, the import, and its statements', () => {
    const { services, mono, black } = setup();
    const ids = { mono: mono.id, black: black.id };
    importRowsIntoBlack(services, ids, [full({ bank_transaction_id: 'T1' })]);
    const second = importRowsIntoBlack(services, ids, [
      full({ bank_transaction_id: 'T1' }),
      full({ bank_transaction_id: 'T2' }),
    ]);
    expect(unwrap(services.statementImports.batchDelete([second]))).toMatchObject({
      deleted: 1,
      created: 1,
      undone: 0,
      kept: 0,
    });
    expect(picked(services, ['bank_transaction_id'])).toEqual([{ bank_transaction_id: 'T1' }]);
    expect(services.statementImports.list().total).toBe(1);
    expect(services.statements.list().items.every((statement) => statement.import_id !== second)).toBe(true);
  });

  it('the undo of a bank statement deletes the other sides it wrote', () => {
    const { services, mono, black } = setup();
    const binance = unwrap(services.institutions.create({ name: 'Binance', kind: 'exchange' }));
    const spot = addAccount(services, { institution_id: binance.id, name: 'Main' });
    const { statement_import_id: id } = importSteps(services, mono.id, black.id, [
      stepOf([HEADER, row({ original_amount: '-200' })], 'Transactions'),
      stepOf(
        [
          [...HEADER, 'account_id'],
          [...row({ original_amount: '200' }), String(spot.id)],
        ],
        'P2P to exchange',
      ),
    ]);
    expect(deleteImportsAndCount(services, [id as number])).toEqual({ created: 2, undone: 0, kept: 0 });
    expect(services.transactions.list().total).toBe(0);
    expect(services.statements.list().total).toBe(0);
  });

  it('a created transaction is deleted also when a later import filled or changed it', () => {
    const { services, mono, black } = setup();
    const ids = { mono: mono.id, black: black.id };
    const first = importRowsIntoBlack(services, ids, [
      full({ bank_transaction_id: 'T1' }),
      full({ bank_transaction_id: 'T2' }),
    ]);
    importRowsIntoBlack(services, ids, [
      full({ bank_transaction_id: 'T1', bank_category: 'Food' }),
      full({ bank_transaction_id: 'T2', original_amount: '12' }),
    ]);
    expect(deleteImportsAndCount(services, [first])).toEqual({ created: 2, undone: 0, kept: 0 });
    expect(services.transactions.list().total).toBe(0);
  });

  it('a field the import wrote goes back to the value before', () => {
    const { services, mono, black } = setup();
    const ids = { mono: mono.id, black: black.id };
    importRowsIntoBlack(services, ids, [
      full({ bank_transaction_id: 'T1', bank_status: 'Pending', bank_category: 'Food' }),
    ]);
    const second = importRowsIntoBlack(services, ids, [
      full({ bank_transaction_id: 'T1', bank_category: 'Cafe', original_amount: '11' }),
    ]);
    expect(deleteImportsAndCount(services, [second])).toEqual({ created: 0, undone: 3, kept: 0 });
    expect(picked(services, ['original_amount', 'bank_status', 'bank_category'])).toEqual([
      { original_amount: 10, bank_status: 'Pending', bank_category: 'Food' },
    ]);
  });

  it('a field a later import wrote again stays, and is counted as kept', () => {
    const { services, mono, black } = setup();
    const ids = { mono: mono.id, black: black.id };
    importRowsIntoBlack(services, ids, [full({ bank_transaction_id: 'T1', bank_status: 'Pending' })]);
    const second = importRowsIntoBlack(services, ids, [
      full({ bank_transaction_id: 'T1', bank_status: 'Booked', original_amount: '11' }),
    ]);
    importRowsIntoBlack(services, ids, [
      full({ bank_transaction_id: 'T1', bank_status: 'Done', original_amount: '11' }),
    ]);
    expect(deleteImportsAndCount(services, [second])).toEqual({ created: 0, undone: 1, kept: 1 });
    expect(picked(services, ['original_amount', 'bank_status'])).toEqual([
      { original_amount: 10, bank_status: 'Done' },
    ]);
  });

  it('a field the import filled goes back to empty', () => {
    const { services, mono, black } = setup();
    const ids = { mono: mono.id, black: black.id };
    importRowsIntoBlack(services, ids, [full({ bank_transaction_id: 'T1' })]);
    const second = importRowsIntoBlack(services, ids, [full({ bank_transaction_id: 'T1', bank_category: 'Food' })]);
    expect(deleteImportsAndCount(services, [second])).toEqual({ created: 0, undone: 1, kept: 0 });
    expect(picked(services, ['bank_category'])).toEqual([{ bank_category: null }]);
  });

  it('an amount that goes back is converted again', () => {
    const { services, mono, main } = setup();
    addRate(services, '2026-03-10', 'USD', 'EUR', 0.5);
    const ids = { mono: mono.id, black: main.id };
    importRowsIntoBlack(services, ids, [full({ bank_transaction_id: 'T1', original_currency: 'USD' })]);
    const second = importRowsIntoBlack(services, ids, [
      full({ bank_transaction_id: 'T1', original_currency: 'USD', original_amount: '30' }),
    ]);
    const inEur = () =>
      services.transactions
        .list({ currency: 'EUR' })
        .items.map(({ original_amount, amount }) => [original_amount, amount]);
    expect(inEur()).toEqual([[30, 15]]);
    deleteImportsAndCount(services, [second]);
    expect(inEur()).toEqual([[10, 5]]);
  });

  it('undoCounts answers what a delete would do and changes nothing', () => {
    const { services, mono, black } = setup();
    const ids = { mono: mono.id, black: black.id };
    importRowsIntoBlack(services, ids, [full({ bank_transaction_id: 'T1' })]);
    const second = importRowsIntoBlack(services, ids, [
      full({ bank_transaction_id: 'T1', bank_category: 'Food' }),
      full({ bank_transaction_id: 'T2' }),
    ]);
    expect(services.statementImports.undoCounts([second])).toEqual({ created: 1, undone: 1, kept: 0, records: [] });
    expect(services.statementImports.list().total).toBe(2);
    expect(picked(services, ['bank_transaction_id', 'bank_category'])).toEqual([
      { bank_transaction_id: 'T1', bank_category: 'Food' },
      { bank_transaction_id: 'T2', bank_category: null },
    ]);
  });

  it('several imports are undone newest first: a field two of them wrote goes back through both', () => {
    const { services, mono, black } = setup();
    const ids = { mono: mono.id, black: black.id };
    importRowsIntoBlack(services, ids, [full({ bank_transaction_id: 'T1', bank_status: 'Pending' })]);
    const second = importRowsIntoBlack(services, ids, [full({ bank_transaction_id: 'T1', bank_status: 'Booked' })]);
    const third = importRowsIntoBlack(services, ids, [full({ bank_transaction_id: 'T1', bank_status: 'Done' })]);
    expect(deleteImportsAndCount(services, [second, third])).toEqual({ created: 0, undone: 2, kept: 0 });
    expect(picked(services, ['bank_status'])).toEqual([{ bank_status: 'Pending' }]);
  });

  it('the transactions of other imports stay as they are', () => {
    const { services, mono, black, main } = setup();
    importRowsIntoBlack(services, { mono: mono.id, black: main.id }, [
      full({ bank_transaction_id: 'M1', bank_category: 'Rent' }),
    ]);
    const ids = { mono: mono.id, black: black.id };
    const own = importRowsIntoBlack(services, ids, [full({ bank_transaction_id: 'T1' })]);
    deleteImportsAndCount(services, [own]);
    expect(picked(services, ['bank_transaction_id', 'bank_category'])).toEqual([
      { bank_transaction_id: 'M1', bank_category: 'Rent' },
    ]);
  });

  it('a delete that would take a currency back to empty beside the amount another import wrote fails and changes nothing', () => {
    const { services, mono, black } = setup();
    const ids = { mono: mono.id, black: black.id };
    const header = [...HEADER_WITH_STATUS_AND_CATEGORY, 'bank_original_amount', 'bank_original_currency'];
    importRowsIntoBlack(services, ids, [[...full({ bank_transaction_id: 'T1' }), '', '']], header);
    const filled = importRowsIntoBlack(services, ids, [[...full({ bank_transaction_id: 'T1' }), '20', 'USD']], header);
    importRowsIntoBlack(services, ids, [[...full({ bank_transaction_id: 'T1' }), '21', 'USD']], header);
    const result = services.statementImports.batchDelete([filled]);
    expect(result.ok).toBe(false);
    expect(services.statementImports.list().total).toBe(3);
    expect(picked(services, ['bank_original_amount', 'bank_original_currency'])).toEqual([
      { bank_original_amount: 21, bank_original_currency: 'USD' },
    ]);
  });

  it('the fields a later import wrote on a transaction an earlier one of the selection created are not counted', () => {
    const { services, mono, black } = setup();
    const ids = { mono: mono.id, black: black.id };
    const first = importRowsIntoBlack(services, ids, [full({ bank_transaction_id: 'T1' })]);
    const second = importRowsIntoBlack(services, ids, [
      full({ bank_transaction_id: 'T1', bank_category: 'Food', original_amount: '11' }),
    ]);
    expect(services.statementImports.undoCounts([first, second])).toEqual({
      created: 1,
      undone: 0,
      kept: 0,
      records: [],
    });
    expect(deleteImportsAndCount(services, [first, second])).toEqual({ created: 1, undone: 0, kept: 0 });
    expect(services.transactions.list().total).toBe(0);
  });

  it('an import given twice is undone once', () => {
    const { services, mono, black } = setup();
    const ids = { mono: mono.id, black: black.id };
    importRowsIntoBlack(services, ids, [full({ bank_transaction_id: 'T1' })]);
    const second = importRowsIntoBlack(services, ids, [full({ bank_transaction_id: 'T1', bank_category: 'Food' })]);
    expect(services.statementImports.undoCounts([second, second])).toEqual({
      created: 0,
      undone: 1,
      kept: 0,
      records: [],
    });
    expect(deleteImportsAndCount(services, [second, second])).toEqual({ created: 0, undone: 1, kept: 0 });
  });

  it('undo of the statement import removes the transactions of every step', () => {
    const { services, mono, black } = setup();
    importInto(services, mono.id, black.id, [HEADER, row({ bank_description: 'Kept' })]);
    const result = importSteps(services, mono.id, black.id, [
      stepOf([HEADER, row({ original_amount: '-10', bank_description: 'Out' })], 'Money out'),
      stepOf([HEADER, row({ original_amount: '25', bank_description: 'In' })], 'Money in'),
    ]);
    expect(deleteImportsAndCount(services, [result.statement_import_id as number])).toEqual({
      created: 2,
      undone: 0,
      kept: 0,
    });
    expect(picked(services, ['bank_description'])).toEqual([{ bank_description: 'Kept' }]);
  });
});

describe('StatementImportService undo of transactions with records', () => {
  it('the undo of a statement import deletes the records of the transactions it deletes, and undoCounts names them per table', () => {
    const setup = linksSetup();
    const { services, mono, black, food, link } = setup;
    const later = importInto(services, mono.id, black.id, [
      HEADER,
      row({ bank_description: 'Taxi', original_amount: '-20', bank_transaction_id: 'TX-7' }),
    ]).statement_import_id as number;
    const expense = link('Taxi', 'expenses', { original_amount: 18, category_id: food.id });
    link('Taxi', 'commissions', { original_amount: 2 });

    expect(services.statementImports.undoCounts([later])).toEqual({
      created: 1,
      undone: 0,
      kept: 0,
      records: [
        { table: 'commissions', count: 1, currencies: [] },
        { table: 'expenses', count: 1, currencies: [] },
      ],
    });
    unwrap(services.statementImports.batchDelete([later]));

    expect(services.expenses.get(expense.id)).toBeNull();
    expect(services.commissions.list().total).toBe(0);
  });

  it('the undo of a statement import deletes the trades of its transactions, and undoCounts names them', () => {
    const { services, ibkr, gold, link } = linksSetup();
    const later = importInto(services, ibkr.id, gold.id, [
      HEADER,
      row({
        bank_description: 'Buy VT',
        original_amount: '-1002',
        original_currency: 'USD',
        bank_transaction_id: 'TR-2',
      }),
    ]).statement_import_id as number;
    const investment = link('Buy VT', 'investments', { stock: 'VT', quantity: 10, original_amount: 1000 });
    link('Buy VT', 'commissions', { original_amount: 2 });

    expect(services.statementImports.undoCounts([later]).records).toEqual([
      { table: 'commissions', count: 1, currencies: [] },
      { table: 'investments', count: 1, currencies: [] },
    ]);
    unwrap(services.statementImports.batchDelete([later]));

    expect(services.investments.get(investment.id)).toBeNull();
    expect(services.commissions.list().total).toBe(0);
  });
});
