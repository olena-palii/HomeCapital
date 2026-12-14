import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { eq } from 'drizzle-orm';
import { expenses, memoryDb } from '@db';
import { builtInOf } from '../proposals/helpers';
import { approvalsSetup, byHand, unwrap } from './helpers';
import type { ApprovalsSetup } from './helpers';

beforeEach(() => vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-06-15T10:00:00Z') }));
afterEach(() => vi.useRealTimers());

const IGNORE = { results: [{ action: 'ignore' }] };
const AUTO = { auto_approve: true };

/** What a listed row says of the approval of a transaction: its source, and whether its record was edited. */
function shownOf(setup: ApprovalsSetup, description: string) {
  const [row] = setup.services.transactions.list({ id: [setup.tx(description)] }).items;
  return [row.approval_source, row.approval_edited];
}

/** The source of each transaction, by its listed row. */
const sources = (setup: ApprovalsSetup, ...descriptions: string[]) =>
  descriptions.map((description) => shownOf(setup, description)[0]);

/** The descriptions of the transactions the filters keep, A to Z. */
const listed = (setup: ApprovalsSetup, filter: object) =>
  setup.services.transactions
    .list({ ...filter, size: 100 })
    .items.map((row) => row.bank_description)
    .sort();

/** Moves the clock of the writes and that of the services on. */
function later(setup: ApprovalsSetup, seconds = 60) {
  vi.setSystemTime(Date.now() + seconds * 1000);
  setup.clock.add(seconds);
}

/** Gives the expense of a transaction a description, as the user does. */
const edit = (setup: ApprovalsSetup, description: string) =>
  unwrap(setup.services.expenses.update(setup.records(description)[0].id, { description: 'Week' }));

describe('ApprovalService: the source of an approval', () => {
  it('Approve of one match and for a selection is manual', () => {
    const setup = approvalsSetup();
    setup.spend('SILPO 1', 'SILPO 2');
    setup.ruleFor('SILPO');
    setup.approve('SILPO 1');
    setup.batch('SILPO 2');

    expect(sources(setup, 'SILPO 1', 'SILPO 2')).toEqual(['manual', 'manual']);
    expect(setup.services.approvals.of(setup.tx('SILPO 1'))).toMatchObject({ source: 'manual' });
  });

  it('the approvals of an import by a rule with auto approval are automatic, the other side of a transfer and an ignored one too', () => {
    const setup = approvalsSetup();
    unwrap(setup.services.rules.update(builtInOf(setup, 'transfer').id, AUTO));
    setup.ruleFor('Streaming', AUTO);
    setup.ruleFor('Check', { ...IGNORE, ...AUTO });
    setup.spend({ bank_description: 'Out', original_amount: -500 }, 'Streaming', 'Check');
    setup.file(setup.privat, [
      { bank_description: 'In', original_amount: 500, date: '2026-03-04', account_number: '11112222' },
    ]);

    expect(sources(setup, 'Out', 'In', 'Streaming', 'Check')).toEqual(Array(4).fill('auto'));
    expect(setup.services.approvals.of(setup.tx('Streaming'))).toMatchObject({ source: 'auto' });
  });

  it('a fee approved at an import together with its operation is automatic', () => {
    const setup = approvalsSetup();
    const usd = { original_currency: 'USD', date: '2026-03-08', account_number: '33334444' };
    unwrap(setup.services.rules.update(builtInOf(setup, 'commission').id, AUTO));
    setup.ruleFor('Income', {
      results: [{ action: 'create', table: 'incomes', income_category_id: setup.salary.id }],
      ...AUTO,
    });

    setup.file(setup.xtb, [
      { ...usd, bank_description: 'Income', original_amount: 1000, bank_commission_amount: 2 },
      { ...usd, bank_description: 'Fee', original_amount: -2 },
    ]);

    expect(sources(setup, 'Income', 'Fee')).toEqual(['auto', 'auto']);
  });

  it('the approvals at the save of a rule with auto approval are automatic', () => {
    const setup = approvalsSetup();
    setup.spend('SILPO');
    const rule = setup.ruleFor('SILPO');

    unwrap(setup.services.proposals.saveRule(rule.id, AUTO, { confirmed: true }));

    expect(sources(setup, 'SILPO')).toEqual(['auto']);
  });

  it('a transaction approved by New record, or ignored by hand, is manual, and a pending one has no source', () => {
    const setup = approvalsSetup();
    setup.spend('SILPO', 'Check', 'Shoes');
    byHand(setup, 'SILPO', 'expenses', { category_id: setup.groceries.id });
    unwrap(setup.services.transactions.ignore([setup.tx('Check')]));

    expect(sources(setup, 'SILPO', 'Check', 'Shoes')).toEqual(['manual', 'manual', null]);
  });

  it('an automatic approval undone and approved by the user is manual', () => {
    const setup = approvalsSetup();
    setup.ruleFor('SILPO', AUTO);
    setup.spend('SILPO');
    setup.undo(['SILPO']);
    setup.approve('SILPO');

    expect(sources(setup, 'SILPO')).toEqual(['manual']);
  });

  it('an ignored transaction restored and ignored again by hand is manual', () => {
    const setup = approvalsSetup();
    setup.ruleFor('Check', { ...IGNORE, ...AUTO });
    setup.spend('Check');
    setup.services.transactions.restore([setup.tx('Check')]);
    later(setup);
    unwrap(setup.services.transactions.ignore([setup.tx('Check')]));

    expect(sources(setup, 'Check')).toEqual(['manual']);
    expect(listed(setup, { approval_source: ['auto'] })).toEqual([]);
  });

  it('a listed row says whether its record was edited, for an automatic approval and for Approve, never for New record', () => {
    const setup = approvalsSetup();
    setup.ruleFor('Streaming', AUTO);
    setup.spend('Streaming 1', 'Streaming 2', 'SILPO', 'Shoes');
    setup.ruleFor('SILPO');
    setup.approve('SILPO');
    byHand(setup, 'Shoes', 'expenses', { category_id: setup.groceries.id });
    later(setup);
    for (const description of ['Streaming 1', 'SILPO', 'Shoes']) edit(setup, description);

    expect(['Streaming 1', 'Streaming 2', 'SILPO', 'Shoes'].map((each) => shownOf(setup, each))).toEqual([
      ['auto', true],
      ['auto', false],
      ['manual', true],
      ['manual', false],
    ]);
  });
});

describe('TransactionService: the filters of the approval', () => {
  /**
   * Approved or ignored on three local days, 15 to 17 June: an automatic approval and an automatic Ignore, Approve, and
   * a record by hand; one is pending. The database dates a record itself, so its time is written here.
   */
  function filterSetup() {
    const db = memoryDb();
    const setup = approvalsSetup(db);
    const at = (day: number, hour = 12) => new Date(2026, 5, day, hour).getTime() / 1000;
    setup.ruleFor('Streaming', AUTO);
    setup.ruleFor('Check', { ...IGNORE, ...AUTO });
    setup.clock.at = new Date(at(15) * 1000);
    setup.spend('Streaming', 'Check', 'SILPO', 'Shoes', 'Waiting');
    const silpo = setup.ruleFor('SILPO');
    setup.approve('SILPO');
    byHand(setup, 'Shoes', 'expenses', { category_id: setup.groceries.id });
    // The first and the last hour of a day are both of it.
    for (const [description, time] of [
      ['Streaming', at(15)],
      ['SILPO', at(16, 0)],
      ['Shoes', at(17, 23)],
    ] as const)
      db.update(expenses)
        .set({ created_at: time })
        .where(eq(expenses.transaction_id, setup.tx(description)))
        .run();
    return { ...setup, silpo };
  }

  it('the filter Approval keeps the manual or the automatic ones, and both together keep all', () => {
    const setup = filterSetup();

    expect(listed(setup, { approval_source: ['auto'] })).toEqual(['Check', 'Streaming']);
    expect(listed(setup, { approval_source: ['manual'] })).toEqual(['SILPO', 'Shoes']);
    expect(listed(setup, { approval_source: ['manual', 'auto'] })).toHaveLength(5);
    expect(listed(setup, { approval_source: [] })).toHaveLength(5);
  });

  it('the filter Approval leaves out a transaction an edit of its amount made pending again', () => {
    const setup = filterSetup();
    unwrap(setup.services.expenses.update(setup.records('Streaming')[0].id, { original_amount: 4 }));

    expect(setup.status('Streaming')).toBe('pending');
    expect(listed(setup, { approval_source: ['auto'] })).toEqual(['Check']);
    expect(listed(setup, { approval_source: ['manual'] })).toEqual(['SILPO', 'Shoes']);
  });

  it('the filter Approval date keeps the transactions approved or ignored within the days, both counted, with one end open too', () => {
    const setup = filterSetup();

    expect(listed(setup, { approval_date: { from: '2026-06-16', to: '2026-06-16' } })).toEqual(['SILPO']);
    expect(listed(setup, { approval_date: { from: '2026-06-16' } })).toEqual(['SILPO', 'Shoes']);
    expect(listed(setup, { approval_date: { to: '2026-06-16' } })).toEqual(['Check', 'SILPO', 'Streaming']);
    expect(listed(setup, { approval_date: { from: '2026-06-17', to: '2026-06-17' } })).toEqual(['Shoes']);
    expect(listed(setup, { approval_date: {} })).toHaveLength(5);
  });

  it('the filters Approval, Approval date, and Rule join, in the list, in the counts of the tabs, and in an undo by filters', () => {
    const setup = filterSetup();
    const manual = { approval_source: ['manual' as const] };
    const day = { approval_date: { from: '2026-06-16', to: '2026-06-17' } };

    expect(listed(setup, { ...manual, ...day, approval_rule_id: [setup.silpo.id] })).toEqual(['SILPO']);
    expect(listed(setup, { approval_source: ['auto'], ...day })).toEqual([]);
    expect(setup.services.transactions.statusCounts({ ...manual, ...day })).toEqual({
      pending: 0,
      approved: 2,
      ignored: 0,
    });
    const auto = { approval_source: ['auto' as const], status: ['approved' as const] };
    expect(unwrap(setup.services.approvals.undo({ ...auto, excludeIds: [] }))).toMatchObject({ undone: 1 });
    expect(['Streaming', 'SILPO'].map(setup.status)).toEqual(['pending', 'approved']);
    expect(
      unwrap(setup.services.approvals.undo({ ...manual, status: ['approved'], excludeIds: [setup.tx('SILPO')] })),
    ).toMatchObject({ undone: 0, manual: 1 });
  });
});
