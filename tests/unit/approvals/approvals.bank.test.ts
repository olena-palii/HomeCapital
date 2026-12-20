import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { bankSetup, unwrap } from './helpers';

const DAYS_AFTER_THE_RECORDS_SQLITE_TIMED_BY_ITS_OWN_CLOCK = new Date('2026-06-15T10:00:00Z');
beforeEach(() => vi.useFakeTimers({ toFake: ['Date'], now: DAYS_AFTER_THE_RECORDS_SQLITE_TIMED_BY_ITS_OWN_CLOCK }));
afterEach(() => vi.useRealTimers());

const CHOICE = ['pending', '2 options', 'choice'];
const TRANSPORT = 'Expense · Transport';
const GROCERIES = 'Expense · Groceries';

describe('ApprovalService: answers of reviews of the bank', () => {
  it('undo of the new option deletes its record and makes the replaced one again with its values, its approval, and its source, and opens the review again', () => {
    const { services, approved, bank, shown, answer, expenseOf, txOf, later, groceries } = bankSetup();
    approved({ id: 'T1', description: 'SILPO' });
    later();
    unwrap(services.expenses.update(expenseOf('T1').id, { description: 'Picnic', mandatory: true }));
    const approval = services.approvals.of(txOf('T1'));
    bank({ id: 'T1', description: 'UBER' });
    later();
    answer('T1', TRANSPORT);
    const made = expenseOf('T1');

    expect(services.approvals.undoCounts([txOf('T1')])).toMatchObject({ undone: 1, replaced: 1 });
    expect(unwrap(services.approvals.undo([txOf('T1')]))).toMatchObject({ undone: 1, replaced: 1, status: 'pending' });

    expect(services.expenses.get(made.id)).toBeNull();
    expect(expenseOf('T1')).toMatchObject({
      category_id: groceries.id,
      description: 'Picnic',
      mandatory: true,
      original_amount: 10,
      transaction_id: txOf('T1'),
    });
    expect(services.approvals.of(txOf('T1'))).toEqual(approval);
    expect(approval).toMatchObject({ source: 'manual', rules: ['Rule SILPO'], edited: true });
    expect(shown('T1')).toEqual(CHOICE);
    expect(answer('T1', GROCERIES)).toMatchObject({ status: 'approved' });
  });

  it('undo of the new option of an ignored transaction ignores it again', () => {
    const { services, bank, shown, answer, txOf } = bankSetup();
    bank({ id: 'T1', description: 'Shop' });
    unwrap(services.transactions.ignore([txOf('T1')]));
    bank({ id: 'T1', description: 'UBER' });
    answer('T1', TRANSPORT);

    expect(unwrap(services.approvals.undo([txOf('T1')]))).toMatchObject({ undone: 1, replaced: 0, status: 'pending' });

    expect(services.expenses.list({ size: 10 }).items).toEqual([]);
    expect(shown('T1')).toEqual(CHOICE);
    answer('T1', 'Ignore');
    expect(shown('T1')).toEqual(['ignored', null, null]);
  });

  it('what went back to Pending with the old record stays there after the undo, with its proposal', () => {
    const { services, bank, shown, proposalOf, answer, txOf, groceries } = bankSetup();
    bank(
      { id: 'P1', description: 'Shop 7 A', amount: -90, date: '2026-03-02' },
      { id: 'R1', description: 'Shop 7', amount: 45, date: '2026-03-10' },
    );
    const defaults = unwrap(services.transactionLinks.defaults(txOf('P1'), 'expenses'));
    unwrap(services.transactionLinks.create(txOf('P1'), 'expenses', { ...defaults, category_id: groceries.id }));
    const [refund] = proposalOf('R1')?.matches ?? [];
    unwrap(services.proposals.approve(txOf('R1'), refund.key));
    bank({ id: 'P1', description: 'Shop 7 UBER', amount: -90, date: '2026-03-02' });
    answer('P1', TRANSPORT);
    expect(shown('R1')[0]).toBe('pending');

    unwrap(services.approvals.undo([txOf('P1')]));

    expect(shown('R1')).toEqual(['pending', 'Refund of Expense · Groceries', 'suggestion']);
    expect(proposalOf('R1')?.matches.map((match) => match.target?.id)).toEqual([txOf('P1')]);
  });

  it('undo of Keep as is opens the review again', () => {
    const { services, approved, bank, shown, answer, expenseOf, txOf } = bankSetup();
    approved({ id: 'T1', description: 'SILPO' });
    bank({ id: 'T1', description: 'UBER' });
    const before = expenseOf('T1');
    answer('T1', GROCERIES);

    expect(services.approvals.undoCounts([txOf('T1')])).toMatchObject({ undone: 1, replaced: 0, records: [] });
    expect(unwrap(services.approvals.undo([txOf('T1')]))).toMatchObject({ undone: 1, status: 'pending' });

    expect(shown('T1')).toEqual(CHOICE);
    expect(expenseOf('T1')).toEqual(before);
    expect(services.approvals.of(txOf('T1'))).toMatchObject({ rules: ['Rule SILPO'] });
  });

  it('both answers are manual approvals with their time, and Keep as is has no rule', () => {
    const { services, approved, bank, answer, txOf, clock, later } = bankSetup();
    approved({ id: 'T1', description: 'SILPO' }, { id: 'T2', description: 'SILPO' });
    bank({ id: 'T1', description: 'UBER' }, { id: 'T2', description: 'UBER' });
    later();
    const at = Math.floor(clock.now().getTime() / 1000);

    answer('T1', GROCERIES);
    answer('T2', TRANSPORT);

    expect(services.approvals.of(txOf('T1'))).toMatchObject({ approved_at: at, source: 'manual', rules: [] });
    expect(services.approvals.of(txOf('T2'))).toMatchObject({
      approved_at: at,
      source: 'manual',
      rules: ['Rule UBER'],
    });
    const listed = services.transactions.list({ id: ['T1', 'T2'].map(txOf), currency: 'EUR' }).items;
    expect(listed.map((row) => [row.approval_source, row.approval_edited])).toEqual([
      ['manual', false],
      ['manual', false],
    ]);
  });

  it('undo of a selection leaves a record edited after the answer, and counts the replaced records it makes again', () => {
    const { services, approved, bank, answer, expenseOf, txOf, later, groceries, transport } = bankSetup();
    approved({ id: 'T1', description: 'SILPO' }, { id: 'T2', description: 'SILPO' });
    bank({ id: 'T1', description: 'UBER' }, { id: 'T2', description: 'UBER' });
    answer('T1', TRANSPORT);
    answer('T2', TRANSPORT);
    later();
    unwrap(services.expenses.update(expenseOf('T1').id, { description: 'Taxi' }));
    const ids = ['T1', 'T2'].map(txOf);

    expect(services.approvals.undoCounts(ids)).toMatchObject({ undone: 1, kept: 1, replaced: 1 });
    expect(unwrap(services.approvals.undo(ids))).toMatchObject({ undone: 1, kept: 1, replaced: 1 });

    expect(expenseOf('T1')).toMatchObject({ category_id: transport.id, description: 'Taxi' });
    expect(expenseOf('T2').category_id).toBe(groceries.id);
    expect(unwrap(services.approvals.undo(ids, { edited: true }))).toMatchObject({ undone: 2, replaced: 1 });
    expect(expenseOf('T1').category_id).toBe(groceries.id);
  });

  it('undo of an option Ignore of a shared proposal restores the transaction and makes its record again', () => {
    const { services, approved, bank, shown, expenseOf, txOf, ruleFor, groceries } = bankSetup();
    ruleFor('FEE', { results: [{ action: 'ignore' }] });
    approved({ id: 'T1', description: 'SILPO' });
    bank({ id: 'T1', description: 'FEE' });
    const [ignore] = services.proposals.shared([txOf('T1')]);
    expect(ignore.label).toBe('Ignore');

    expect(unwrap(services.proposals.batchApprove([txOf('T1')], ignore.key))).toMatchObject({
      approved: 0,
      ignored: 1,
    });
    expect(shown('T1')).toEqual(['ignored', null, null]);
    expect(services.approvals.undoCounts([txOf('T1')])).toMatchObject({ undone: 1, restored: 1, replaced: 1 });

    unwrap(services.approvals.undo([txOf('T1')]));
    expect(expenseOf('T1').category_id).toBe(groceries.id);
    expect(shown('T1')).toEqual(CHOICE);
  });
});
