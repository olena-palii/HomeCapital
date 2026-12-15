import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { and, eq } from 'drizzle-orm';
import {
  commissions,
  cryptoInvestments,
  dividends,
  expenses,
  incomes,
  investments,
  memoryDb,
  taxes,
  transferSides,
} from '@db';
import type { DrizzleDB } from '@db';
import { NOW } from '../balances/helpers';
import { MARCH, approvalsSetup, byHand, reviewsSetup, transferOf, unwrap } from '../approvals/helpers';
import { sideOf } from '../proposals/helpers';

// The clock of the writes is that of the services: the time of the last write of a record is in the history.
beforeEach(() => vi.useFakeTimers({ toFake: ['Date'], now: NOW }));
afterEach(() => vi.useRealTimers());

const AUTO = { auto_approve: true };
const IGNORE = { results: [{ action: 'ignore' }] };

/** Each entry as its kind, its operation, and the label of its record. */
const shortly = (entries: ReturnType<HistorySetup['history']>) =>
  entries.map((entry) =>
    entry.kind === 'record'
      ? [entry.operation, entry.record.label]
      : [entry.kind, entry.kind === 'import' ? entry.operation : null],
  );

/** The tables of records, each with the column that holds its transaction. */
const recordTables = [expenses, incomes, taxes, commissions, dividends, transferSides, investments, cryptoInvestments];

/**
 * The services of `approvalsSetup` on a database the test writes: `history` reads the history of a transaction by
 * its description, `now` is the time of the clock in seconds, `later` moves the clocks on, and `madeAt` writes the
 * time the records of a transaction were made, as SQLite takes it by its own clock.
 * @param make - the services the test starts from: those of `approvalsSetup` by default.
 */
function historySetup<S extends ReturnType<typeof approvalsSetup>>(
  make: (db: DrizzleDB) => S = approvalsSetup as (db: DrizzleDB) => S,
) {
  const db = memoryDb();
  const setup = make(db);
  const history = (description: string) => setup.services.transactionHistory.of(setup.tx(description));
  const now = () => Math.floor(setup.clock.at.getTime() / 1000);
  const later = (seconds = 60) => {
    vi.setSystemTime(Date.now() + seconds * 1000);
    setup.clock.add(seconds);
  };
  /**
   * @param description - the transaction.
   * @param at - the time, in seconds; the time of the clock when not given.
   * @param id - only the record of this id; a side by the id of its row.
   */
  const madeAt = (description: string, at = now(), id?: number) => {
    for (const table of recordTables)
      db.update(table)
        .set({ created_at: at })
        .where(and(eq(table.transaction_id, setup.tx(description)), id === undefined ? undefined : eq(table.id, id)))
        .run();
  };
  return { ...setup, db, history, now, later, madeAt };
}

type HistorySetup = ReturnType<typeof historySetup<ReturnType<typeof approvalsSetup>>>;

describe('TransactionHistoryService.of', () => {
  it('a transaction made by an import and approved by a rule with auto approval has its record, Automatic with the rule, above the import', () => {
    const setup = historySetup();
    setup.ruleFor('Streaming', AUTO);
    const imported = setup.now();
    setup.spend('Streaming');
    setup.madeAt('Streaming', imported + 5);
    const [expense] = setup.records('Streaming');

    expect(setup.history('Streaming')).toEqual([
      {
        kind: 'record',
        at: imported + 5,
        operation: 'created',
        record: { table: 'expenses', id: expense.id, label: 'Groceries', original_amount: 10 },
        source: 'auto',
        rules: ['Rule Streaming'],
      },
      expect.objectContaining({ kind: 'import', at: imported, file_name: 'statement.csv', operation: 'created' }),
    ]);
  });

  it('Approve of the user makes the entry of the record Manual with the rule, and New record Manual without one', () => {
    const setup = historySetup();
    setup.spend('SILPO', 'Shoes');
    setup.ruleFor('SILPO');
    setup.approve('SILPO');
    byHand(setup, 'Shoes', 'expenses', { category_id: setup.subscriptions.id });

    expect(setup.history('SILPO')[0]).toMatchObject({
      operation: 'created',
      record: { label: 'Groceries' },
      source: 'manual',
      rules: ['Rule SILPO'],
    });
    expect(setup.history('Shoes')[0]).toMatchObject({
      operation: 'created',
      record: { label: 'Subscriptions' },
      source: 'manual',
      rules: [],
    });
  });

  it('each record of a transaction done by parts has its own entry with its amount, the last one made first', () => {
    const setup = historySetup();
    setup.spend({ bank_description: 'Receipt', original_amount: -50 });
    byHand(setup, 'Receipt', 'expenses', { category_id: setup.groceries.id, original_amount: 30 });
    setup.madeAt('Receipt');
    const pharmacy = byHand(setup, 'Receipt', 'expenses', { category_id: setup.subscriptions.id });
    setup.madeAt('Receipt', setup.now() + 10, pharmacy.id);

    expect(setup.history('Receipt').flatMap((entry) => (entry.kind === 'record' ? [entry.record] : []))).toMatchObject([
      { label: 'Subscriptions', original_amount: 20 },
      { label: 'Groceries', original_amount: 30 },
    ]);
  });

  it('a side of a transfer is an entry of its own transaction, also after a merge', () => {
    const setup = historySetup();
    transferOf(setup);
    sideOf(setup, setup.tx('In'));
    setup.madeAt('In', setup.now() + 10);
    setup.approve('Out');
    const [side] = setup.records('In');
    const [other] = setup.records('Out');

    expect(setup.history('In')[0]).toEqual({
      kind: 'record',
      at: setup.now() + 10,
      operation: 'created',
      record: { table: 'transfers', id: side.id, label: side.label, original_amount: 500 },
      source: 'manual',
      rules: [],
    });
    expect(setup.history('Out')[0]).toMatchObject({
      kind: 'record',
      record: { table: 'transfers', id: other.id, label: other.label },
      source: 'manual',
      rules: ['Built-in: Opposite side of transfer'],
    });
  });

  it('the imports that updated or changed the transaction stand by their time among the records, with their fields', () => {
    const setup = historySetup();
    const row = { bank_description: 'SILPO', bank_transaction_id: 'T1' };
    const created = setup.now();
    setup.spend(row);
    setup.ruleFor('SILPO');
    setup.later();
    setup.approve('SILPO');
    setup.madeAt('SILPO');
    setup.later();
    setup.spend({ ...row, bank_category: '5411' });
    setup.later();
    setup.spend({ ...row, bank_category: '5411', original_amount: -12 });

    expect(
      setup
        .history('SILPO')
        .map((entry) =>
          entry.kind === 'import'
            ? [entry.at - created, entry.operation, entry.changes]
            : [entry.at - created, entry.kind],
        ),
    ).toEqual([
      [180, 'changed', [{ field: 'original_amount', before: -10, after: -12 }]],
      [120, 'updated', [{ field: 'bank_category', before: null, after: '5411' }]],
      [60, 'record'],
      [0, 'created', []],
    ]);
  });

  it('a pending transaction with a part done has the entry of that part, and an unknown transaction has no entries', () => {
    const setup = historySetup();
    setup.spend({ bank_description: 'Receipt', original_amount: -50 });
    byHand(setup, 'Receipt', 'expenses', { category_id: setup.groceries.id, original_amount: 30 });

    expect(setup.status('Receipt')).toBe('pending');
    expect(setup.history('Receipt').map((entry) => entry.kind)).toEqual(['record', 'import']);
    expect(setup.services.transactionHistory.of(9999)).toEqual([]);
  });

  it('a record made by Approve and edited by the user has the entry Edited at the time of its last write, and is named as it is now', () => {
    const setup = historySetup();
    setup.spend('SILPO');
    setup.ruleFor('SILPO');
    setup.approve('SILPO');
    setup.madeAt('SILPO');
    setup.later();
    const [expense] = setup.records('SILPO');
    unwrap(setup.services.expenses.update(expense.id, { category_id: setup.subscriptions.id }));

    const history = setup.history('SILPO');
    expect(shortly(history)).toEqual([
      ['edited', 'Subscriptions'],
      ['created', 'Subscriptions'],
      ['import', 'created'],
    ]);
    expect(history[0]).toMatchObject({ at: setup.now(), source: null, rules: [] });
  });

  it('a part split off is Created, Manual, at the time of the split, and the record split made by an approval is Edited', () => {
    const setup = historySetup();
    setup.spend('SILPO');
    setup.ruleFor('SILPO');
    setup.approve('SILPO');
    setup.madeAt('SILPO');
    setup.later();
    const [expense] = setup.records('SILPO');
    const part = unwrap(
      setup.services.transactionLinks.split('expenses', expense.id, {
        original_amount: 4,
        category_id: setup.subscriptions.id,
      }),
    );
    // SQLite writes the time a record was made by its own clock.
    setup.madeAt('SILPO', setup.now(), part.id);

    const history = setup.history('SILPO');
    expect(shortly(history)).toEqual([
      ['edited', 'Groceries'],
      ['created', 'Subscriptions'],
      ['created', 'Groceries'],
      ['import', 'created'],
    ]);
    expect(history[0]).toMatchObject({ at: setup.now(), record: { original_amount: 6 } });
    expect(history[1]).toMatchObject({
      at: setup.now(),
      record: { id: part.id, original_amount: 4 },
      source: 'manual',
      rules: [],
    });
  });

  it('a record that followed its transaction changed by an import, and one made by New record and edited, have no entry Edited', () => {
    const setup = historySetup();
    const silpo = { bank_description: 'SILPO', bank_transaction_id: 'T1' };
    setup.spend(silpo, 'Shoes');
    setup.ruleFor('SILPO');
    setup.approve('SILPO');
    const shoes = byHand(setup, 'Shoes', 'expenses', { category_id: setup.groceries.id });
    setup.madeAt('SILPO');
    setup.madeAt('Shoes');
    setup.later();
    setup.spend({ ...silpo, original_amount: -12 });
    unwrap(setup.services.expenses.update(shoes.id, { description: 'Boots' }));

    expect(setup.records('SILPO')[0].original_amount).toBe(12);
    expect(shortly(setup.history('SILPO'))).toEqual([
      ['import', 'changed'],
      ['created', 'Groceries'],
      ['import', 'created'],
    ]);
    expect(shortly(setup.history('Shoes'))).toEqual([
      ['created', 'Groceries'],
      ['import', 'created'],
    ]);
  });

  it('an answer about a vacation is an entry Approved of the same record, above the one that made it, and goes with its undo', () => {
    const setup = historySetup(reviewsSetup);
    setup.approved('SILPO');
    setup.madeAt('SILPO');
    setup.save({ periods: [MARCH] });
    setup.later();
    setup.answer('SILPO', 'Expense · Vacation');

    const history = setup.history('SILPO');
    expect(shortly(history)).toEqual([
      ['approved', 'Vacation'],
      ['created', 'Vacation'],
      ['import', 'created'],
    ]);
    expect(history[0]).toMatchObject({ at: setup.now(), source: 'manual', rules: ['Built-in: Vacations'] });
    expect(history[1]).toMatchObject({ source: 'manual', rules: ['Rule SILPO'] });

    setup.undo(['SILPO']);
    expect(shortly(setup.history('SILPO'))).toEqual([
      ['created', 'Groceries'],
      ['import', 'created'],
    ]);
  });

  it('an ignored transaction has the entry Ignored, Automatic with its rule, or Manual when ignored by hand, and none after Restore', () => {
    const setup = historySetup();
    setup.ruleFor('Check', { ...IGNORE, ...AUTO });
    const imported = setup.now();
    setup.spend('Check', 'Shoes');
    setup.later();
    unwrap(setup.services.transactions.ignore([setup.tx('Shoes')]));

    expect(setup.history('Check')).toEqual([
      { kind: 'ignored', at: imported, source: 'auto', rules: ['Rule Check'] },
      expect.objectContaining({ kind: 'import', at: imported }),
    ]);
    expect(setup.history('Shoes')[0]).toEqual({ kind: 'ignored', at: setup.now(), source: 'manual', rules: [] });

    setup.services.transactions.restore([setup.tx('Check'), setup.tx('Shoes')]);
    expect(shortly(setup.history('Check'))).toEqual([['import', 'created']]);
    expect(shortly(setup.history('Shoes'))).toEqual([['import', 'created']]);
  });

  it('an undo of the approval leaves only the imports', () => {
    const setup = historySetup();
    setup.ruleFor('Streaming', AUTO);
    setup.ruleFor('Check', { ...IGNORE, ...AUTO });
    setup.spend('Streaming', 'Check');

    setup.undo(['Streaming', 'Check']);

    expect(shortly(setup.history('Streaming'))).toEqual([['import', 'created']]);
    expect(shortly(setup.history('Check'))).toEqual([['import', 'created']]);
  });

  it('entries of one second stand as Edited, Approved, Created, Ignored, then the imports', () => {
    const parts = historySetup();
    parts.spend('SILPO');
    parts.ruleFor('SILPO');
    parts.approve('SILPO');
    parts.madeAt('SILPO');
    parts.later();
    const [first] = parts.records('SILPO');
    unwrap(parts.services.expenses.update(first.id, { original_amount: 6 }));
    const second = byHand(parts, 'SILPO', 'expenses', { category_id: parts.subscriptions.id });
    parts.madeAt('SILPO', parts.now(), second.id);
    expect(shortly(parts.history('SILPO'))).toEqual([
      ['edited', 'Groceries'],
      ['created', 'Subscriptions'],
      ['created', 'Groceries'],
      ['import', 'created'],
    ]);

    const answered = historySetup(reviewsSetup);
    answered.approved('SILPO');
    answered.madeAt('SILPO');
    answered.save({ periods: [MARCH] });
    answered.answer('SILPO', 'Expense · Vacation');
    expect(new Set(answered.history('SILPO').map((entry) => entry.at)).size).toBe(1);
    expect(shortly(answered.history('SILPO'))).toEqual([
      ['approved', 'Vacation'],
      ['created', 'Vacation'],
      ['import', 'created'],
    ]);

    const ignored = historySetup();
    ignored.ruleFor('Check', { ...IGNORE, ...AUTO });
    ignored.spend('Check');
    expect(shortly(ignored.history('Check'))).toEqual([
      ['ignored', null],
      ['import', 'created'],
    ]);
  });
});
