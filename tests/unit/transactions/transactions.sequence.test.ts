import { describe, it, expect } from 'vitest';
import { unwrap } from '../helpers';
import { HEADER, importInto, row, setup } from './helpers';
import type { Services } from './helpers';

/** Each transaction by its description with its sequence, oldest first. */
const sequences = (services: Services) =>
  services.transactions
    .list({ sortBy: 'sequence', sortOrder: 'asc', size: 100 })
    .items.map((item) => [item.bank_description, item.sequence]);

/** The same, read in the default currency: through the view of the list with the converted amounts. */
const sequencesInEur = (services: Services) =>
  services.transactions
    .list({ currency: 'EUR', sortBy: 'sequence', sortOrder: 'asc', size: 100 })
    .items.map((item) => [item.bank_description, item.sequence]);

/** Imports one row of Black for each description, all on `date` without a time, for the given period. */
function importDescribed(
  base: ReturnType<typeof setup>,
  descriptions: string[],
  options: { date?: string; period?: { from: string; to: string } } = {},
): number {
  const { services, mono, black } = base;
  const rows = descriptions.map((description) =>
    row({ bank_description: description, date: options.date ?? '2026-03-10', bank_transaction_id: description }),
  );
  return importInto(services, mono.id, black.id, [HEADER, ...rows], {
    row_order: 'oldest-first',
    ...(options.period ? { period: options.period } : {}),
  }).statement_import_id as number;
}

describe('TransactionService: the sequence of the transactions after each write', () => {
  it('a statement import of an earlier transaction puts it first and moves every later one by one', () => {
    const base = setup();
    importDescribed(base, ['b', 'c'], { date: '2026-03-10' });
    expect(sequences(base.services)).toEqual([
      ['b', 1],
      ['c', 2],
    ]);
    importDescribed(base, ['a'], { date: '2026-03-01' });
    expect(sequences(base.services)).toEqual([
      ['a', 1],
      ['b', 2],
      ['c', 3],
    ]);
    expect(sequencesInEur(base.services)).toEqual(sequences(base.services));
  });

  it('an import of an own file gives its rows their places among the transactions of statements', () => {
    const base = setup();
    importDescribed(base, ['statement'], { date: '2026-03-10' });
    const result = base.services.transactions.import([
      ['date', 'institution', 'account', 'account_number', 'original_amount', 'original_currency', 'bank_description'],
      ['2026-03-01', 'Monobank', 'Black', '26201234', '5', 'EUR', 'own early'],
      ['2026-03-11', 'Monobank', 'Black', '26201234', '6', 'EUR', 'own late'],
    ]);
    expect(result.imported).toBe(2);
    expect(sequences(base.services)).toEqual([
      ['own early', 1],
      ['statement', 2],
      ['own late', 3],
    ]);
  });

  it('a wider period of a statement that starts it earlier puts the transactions it created before those of a statement of the same day, and a narrower one puts them back', () => {
    const base = setup();
    const { services } = base;
    const first = importDescribed(base, ['first'], { period: { from: '2026-03-05', to: '2026-03-31' } });
    importDescribed(base, ['second'], { period: { from: '2026-03-03', to: '2026-03-31' } });
    expect(sequences(services)).toEqual([
      ['second', 1],
      ['first', 2],
    ]);
    const statementId = services.statementImports.get(first)?.statements[0].id as number;
    unwrap(services.statementImports.updatePeriod(statementId, { from: '2026-03-01', to: '2026-03-31' }));
    expect(sequences(services)).toEqual([
      ['first', 1],
      ['second', 2],
    ]);
    unwrap(services.statementImports.updatePeriod(statementId, { from: '2026-03-04', to: '2026-03-31' }));
    expect(sequences(services)).toEqual([
      ['second', 1],
      ['first', 2],
    ]);
  });

  it('the undo of an import closes the places of the transactions it deleted', () => {
    const base = setup();
    importDescribed(base, ['a'], { date: '2026-03-01' });
    const middle = importDescribed(base, ['b'], { date: '2026-03-05' });
    importDescribed(base, ['c'], { date: '2026-03-10' });
    unwrap(base.services.statementImports.batchDelete([middle]));
    expect(sequences(base.services)).toEqual([
      ['a', 1],
      ['c', 2],
    ]);
  });

  it('the undo of an import that changed the date of a transaction puts the transaction back in its place', () => {
    const base = setup();
    const { services, mono, black } = base;
    importInto(services, mono.id, black.id, [
      HEADER,
      row({ bank_description: 'other', date: '2026-03-05', bank_transaction_id: 'T2' }),
      row({ bank_description: 'moved', date: '2026-03-10', bank_transaction_id: 'T1' }),
    ]);
    const change = importInto(services, mono.id, black.id, [
      HEADER,
      row({ bank_description: 'moved', date: '2026-03-01', bank_transaction_id: 'T1' }),
    ]);
    expect(change.changed).toBe(1);
    expect(sequences(services)).toEqual([
      ['moved', 1],
      ['other', 2],
    ]);
    unwrap(services.statementImports.batchDelete([change.statement_import_id as number]));
    expect(sequences(services)).toEqual([
      ['other', 1],
      ['moved', 2],
    ]);
  });

  it('deleting transactions closes their places', () => {
    const base = setup();
    importDescribed(base, ['a', 'b', 'c']);
    const b = base.services.transactions.list({ size: 100 }).items.find((item) => item.bank_description === 'b')?.id;
    unwrap(base.services.transactions.batchDelete([b as number]));
    expect(sequences(base.services)).toEqual([
      ['a', 1],
      ['c', 2],
    ]);
  });

  it('a record made of a transaction takes the new sequence of its transaction', () => {
    const base = setup();
    const { services } = base;
    importDescribed(base, ['purchase'], { date: '2026-03-10' });
    const food = unwrap(services.categories.create({ name: 'Food' }));
    const id = services.transactions.list({ size: 1 }).items[0].id;
    const defaults = unwrap(services.transactionLinks.defaults(id, 'expenses'));
    unwrap(services.transactionLinks.create(id, 'expenses', { ...defaults, category_id: food.id }));
    const sequenceOfExpense = () => services.expenses.list({ currency: 'EUR' }).items[0].transaction_sequence;
    expect(sequenceOfExpense()).toBe(1);
    importDescribed(base, ['earlier'], { date: '2026-03-01' });
    expect(sequenceOfExpense()).toBe(2);
  });
});
