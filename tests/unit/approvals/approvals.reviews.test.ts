import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { MARCH, byHand, reviewsSetup, unwrap } from './helpers';
import type { ReviewsSetup } from './helpers';

// Days after the records were made, whose time SQLite sets by its own clock.
beforeEach(() => vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-06-15T10:00:00Z') }));
afterEach(() => vi.useRealTimers());

const VACATION = 'Expense · Vacation';
const GROCERIES = 'Expense · Groceries';
const CHOICE = ['pending', '2 options', 'choice'];
const APPROVED = ['approved', null, null];

/** SILPO approved as Groceries by its rule, with the description `Picnic`, and its review open. */
function silpo() {
  const setup = reviewsSetup();
  setup.approved('SILPO');
  setup.save({ periods: [MARCH] });
  setup.later();
  return setup;
}

/** The approval the details of a transaction show. */
const of = ({ services, tx }: ReviewsSetup, description: string) => services.approvals.of(tx(description));

/** What a listed row says of the approval of a transaction: its source, and whether its record was edited. */
const marks = ({ services, tx }: ReviewsSetup, description: string) => {
  const [row] = services.transactions.list({ id: [tx(description)], currency: 'EUR' }).items;
  return [row.approval_source, row.approval_edited];
};

/** The descriptions of the transactions the filters keep, A to Z. */
const listed = ({ services }: ReviewsSetup, filter: object) =>
  services.transactions
    .list({ ...filter, size: 100 })
    .items.map((row) => row.bank_description)
    .sort();

/** Gives the expense of a transaction a description, as the user does. */
const edit = (setup: ReviewsSetup, description: string) => {
  setup.later();
  unwrap(setup.services.expenses.update(setup.expenseOf(description).id, { description: 'Week' }));
};

describe('ApprovalService: the answers of reviews', () => {
  it('undo of an answer gives the expense its previous category, keeps its other values, deletes nothing, and opens the review again, for both answers', () => {
    const setup = reviewsSetup();
    const { services, approved, save, answer, undo, tx, shown, options, expenseOf, later } = setup;
    approved('SILPO', 'ATB');
    for (const each of ['SILPO', 'ATB'])
      unwrap(services.expenses.update(expenseOf(each).id, { description: `Picnic ${each}` }));
    save({ periods: [MARCH] });
    const before = [expenseOf('SILPO'), expenseOf('ATB')];
    later();
    answer('SILPO', VACATION);
    answer('ATB', GROCERIES);
    later();

    const counts = services.approvals.undoCounts([tx('SILPO'), tx('ATB')]);
    const done = undo(['SILPO', 'ATB']);

    expect(done).toEqual({ ...counts, status: 'pending' });
    expect(counts).toEqual({
      undone: 2,
      restored: 0,
      linked: 0,
      edited: 0,
      recategorized: 2,
      replaced: 0,
      kept: 0,
      manual: 0,
      records: [],
    });
    const after = [expenseOf('SILPO'), expenseOf('ATB')];
    expect(after.map((each) => ({ ...each, updated_at: 0 }))).toEqual(
      before.map((each) => ({ ...each, updated_at: 0 })),
    );
    expect([shown('SILPO'), shown('ATB')]).toEqual([CHOICE, CHOICE]);
    expect(options('SILPO')).toEqual([VACATION, GROCERIES]);
  });

  it('undo after the undo of an answer undoes the approval that made the expense', () => {
    const setup = silpo();
    const { services, answer, undo, shown } = setup;
    answer('SILPO', VACATION);
    undo(['SILPO']);
    expect(of(setup, 'SILPO')).toMatchObject({ rules: ['Rule SILPO'] });

    expect(undo(['SILPO'])).toMatchObject({ undone: 1, recategorized: 0, records: [{ table: 'expenses', count: 1 }] });

    expect(services.expenses.list({ size: 10 }).items).toEqual([]);
    expect(shown('SILPO')).toEqual(CHOICE);
    expect(of(setup, 'SILPO')).toBeNull();
  });

  it('undo of an approval from its toast gives back the category of the reviews it answered and deletes the records it made', () => {
    const setup = silpo();
    const { services, spend, ruleFor, tx, shown, groceries, expenseOf } = setup;
    spend('Cafe');
    ruleFor('Cafe');
    const ids = [tx('SILPO'), tx('Cafe')];
    const key = services.proposals.shared(ids).find((each) => each.label === VACATION)?.key;
    const { approval_id } = unwrap(services.proposals.batchApprove(ids, key));

    const done = unwrap(services.approvals.undo({ approval_id: [approval_id ?? 0] }));

    expect(done).toMatchObject({ undone: 2, recategorized: 1, records: [{ table: 'expenses', count: 1 }] });
    expect([shown('SILPO'), shown('Cafe')]).toEqual([CHOICE, CHOICE]);
    expect(expenseOf('SILPO').category_id).toBe(groceries.id);
  });

  it('an automatic approval answered by the user is manual, and automatic again after the undo of the answer', () => {
    const setup = reviewsSetup();
    const { ruleFor, spend, save, answer, undo, later } = setup;
    ruleFor('SILPO', { auto_approve: true });
    spend('SILPO', 'SILPO 2');
    save({ periods: [MARCH] });
    expect(marks(setup, 'SILPO')).toEqual([null, false]);
    expect(of(setup, 'SILPO')).toMatchObject({ source: 'auto' });
    later();

    answer('SILPO', VACATION);
    answer('SILPO 2', GROCERIES);

    expect([marks(setup, 'SILPO'), marks(setup, 'SILPO 2')]).toEqual(Array(2).fill(['manual', false]));
    expect(of(setup, 'SILPO')).toMatchObject({ source: 'manual' });
    expect(listed(setup, { approval_source: ['manual'] })).toEqual(['SILPO', 'SILPO 2']);
    expect(listed(setup, { approval_source: ['auto'] })).toEqual([]);

    undo(['SILPO']);
    save({ periods: [] });
    expect(marks(setup, 'SILPO')).toEqual(['auto', false]);
    expect(listed(setup, { approval_source: ['auto'] })).toEqual(['SILPO']);
  });

  it('the date of an answered transaction is the day of the answer, in its row and in the filters of the date', () => {
    const setup = reviewsSetup();
    const { services, approved, save, answer, clock, tx } = setup;
    const at = (day: number) => new Date(2026, 5, day, 12).getTime() / 1000;
    approved('SILPO', 'ATB');
    save({ periods: [MARCH] });
    clock.at = new Date(at(20) * 1000);
    answer('SILPO', VACATION);
    clock.at = new Date(at(21) * 1000);
    answer('ATB', GROCERIES);

    const row = (currency?: string) => services.transactions.list({ currency, id: [tx('SILPO')] }).items[0];
    expect([row('EUR').status_at, row().status_at]).toEqual([at(20), at(20)]);
    expect(of(setup, 'SILPO')).toMatchObject({ approved_at: at(20) });
    expect(listed(setup, { approval_date: { from: '2026-06-20', to: '2026-06-20' } })).toEqual(['SILPO']);
    expect(listed(setup, { approval_date: { from: '2026-06-21', to: '2026-06-21' } })).toEqual(['ATB']);
  });

  it('the filter Rule and the details give Vacations after the result category, and the rules that made the expense after the current one', () => {
    const setup = silpo();
    const { services, approved, answer, spend, groceries, save, rule, ruleFor } = setup;
    approved({ bank_description: 'Outside', date: '2026-03-12' });
    spend('Shoes');
    save({ periods: [] });
    byHand(setup, 'Shoes', 'expenses', { category_id: groceries.id });
    save({ periods: [MARCH] });
    const [made] = services.rules.list({ search: 'Rule SILPO' }).items;
    void ruleFor;

    answer('SILPO', GROCERIES);
    answer('Shoes', GROCERIES);
    expect(of(setup, 'SILPO')).toMatchObject({ rules: ['Rule SILPO'] });
    expect(of(setup, 'Shoes')).toMatchObject({ source: 'manual', rules: [] });
    expect(listed(setup, { approval_rule_id: [made.id] })).toEqual(['SILPO']);
    expect(services.approvals.ruleChoices().map((each) => each.name)).toEqual(['Rule Outside', 'Rule SILPO']);

    setup.undo(['SILPO']);
    answer('SILPO', VACATION);
    expect(of(setup, 'SILPO')).toMatchObject({ rules: ['Built-in: Vacations'] });
    expect(listed(setup, { approval_rule_id: [rule.id] })).toEqual(['SILPO']);
    expect(listed(setup, { approval_rule_id: [made.id] })).toEqual([]);
    expect(services.approvals.ruleChoices().map((each) => each.name)).toEqual(['Built-in: Vacations', 'Rule Outside']);
  });

  it('neither an answer nor its undo makes the expense edited, and an edit after the answer does', () => {
    const setup = silpo();
    const { answer, undo, save, later } = setup;
    answer('SILPO', VACATION);
    expect([of(setup, 'SILPO')?.edited, marks(setup, 'SILPO')]).toEqual([false, ['manual', false]]);
    later();
    undo(['SILPO']);
    expect(of(setup, 'SILPO')?.edited).toBe(false);
    save({ periods: [] });
    expect(marks(setup, 'SILPO')).toEqual(['manual', false]);
    later();

    save({ periods: [MARCH] });
    answer('SILPO', VACATION);
    edit(setup, 'SILPO');
    expect([of(setup, 'SILPO')?.edited, marks(setup, 'SILPO')]).toEqual([true, ['manual', true]]);
  });

  it('an expense edited before its answer is not edited after it, and is edited again after the undo of the answer', () => {
    const setup = silpo();
    edit(setup, 'SILPO');
    expect(of(setup, 'SILPO')?.edited).toBe(true);
    setup.later();

    setup.answer('SILPO', VACATION);
    expect(of(setup, 'SILPO')?.edited).toBe(false);
    setup.later();

    setup.undo(['SILPO']);
    expect(of(setup, 'SILPO')?.edited).toBe(true);
  });

  it('undo of a selection leaves an expense edited after its answer, and undo of one gives it the previous category', () => {
    const setup = silpo();
    const { answer, undo, vacation, groceries, shown, expenseOf } = setup;
    answer('SILPO', VACATION);
    edit(setup, 'SILPO');

    expect(undo(['SILPO'])).toMatchObject({ undone: 0, recategorized: 0, kept: 1, manual: 0 });
    expect([expenseOf('SILPO').category_id, shown('SILPO')]).toEqual([vacation.id, APPROVED]);

    expect(undo(['SILPO'], { edited: true })).toMatchObject({ undone: 1, recategorized: 1, edited: 0, kept: 0 });
    expect(expenseOf('SILPO')).toMatchObject({ category_id: groceries.id, description: 'Week' });
    expect(shown('SILPO')).toEqual(CHOICE);
  });

  it('undo leaves an expense whose previous category was deleted, and counts it as kept', () => {
    const setup = silpo();
    const { services, answer, undo, vacation, groceries, shown, save, expenseOf } = setup;
    answer('SILPO', VACATION);
    save({ category_ids: [] });
    unwrap(services.rules.batchDelete(services.rules.list({ search: 'Rule SILPO' }).items.map((each) => each.id)));
    unwrap(services.categories.delete(groceries.id));
    const before = expenseOf('SILPO');

    for (const edited of [false, true])
      expect(undo(['SILPO'], { edited })).toMatchObject({ undone: 0, recategorized: 0, kept: 1, manual: 0 });

    expect(before.category_id).toBe(vacation.id);
    expect(expenseOf('SILPO')).toEqual(before);
    expect(shown('SILPO')).toEqual(APPROVED);
    expect(of(setup, 'SILPO')).toMatchObject({ rules: ['Built-in: Vacations'] });
  });

  it('undo of an answer whose review does not open again says its transaction stays approved, and one that puts any on Pending says pending', () => {
    const setup = reviewsSetup();
    const { approved, save, answer, undo, shown } = setup;
    approved('SILPO', 'ATB', { bank_description: 'Cafe', date: '2026-03-08' });
    save({ periods: [MARCH] });
    for (const each of ['SILPO', 'ATB', 'Cafe']) answer(each, VACATION);
    save({ periods: [{ ...MARCH, date_to: '2026-03-05' }] });

    expect(undo(['Cafe'])).toMatchObject({ undone: 1, status: 'approved' });
    expect(shown('Cafe')).toEqual(APPROVED);
    expect(undo(['SILPO'])).toMatchObject({ undone: 1, status: 'pending' });

    save({ enabled: false });
    expect(undo(['ATB', 'Cafe'])).toMatchObject({ undone: 2, status: 'pending' });
    expect([shown('ATB')[0], shown('Cafe')[0]]).toEqual(['approved', 'pending']);
  });

  it('undo of an answer about a refund linked by hand to a purchase of another category is refused with the reason, and writes nothing', () => {
    const setup = reviewsSetup();
    const { services, approved, save, answer, tx, shown, subscriptions, groceries, expenseOf, later } = setup;
    approved('Netflix', { bank_description: 'Money back', original_amount: 4 });
    unwrap(services.expenses.update(expenseOf('Netflix').id, { category_id: subscriptions.id }));
    save({ periods: [MARCH] });
    answer('Money back', VACATION);
    later();
    unwrap(services.refunds.link('expenses', expenseOf('Money back').id, expenseOf('Netflix').id));
    const before = [expenseOf('Money back'), expenseOf('Netflix'), of(setup, 'Money back')];
    expect(before[0]).toMatchObject({ category_id: subscriptions.id });
    later();

    expect(services.approvals.undo([tx('Money back')], { edited: true })).toEqual({
      ok: false,
      issues: [{ message: 'Follows the linked expense' }],
    });

    expect([expenseOf('Money back'), expenseOf('Netflix'), of(setup, 'Money back')]).toEqual(before);
    expect(shown('Money back')).toEqual(APPROVED);
    // No review was left behind, which would open once Vacations fits the expense again.
    unwrap(services.expenses.update(expenseOf('Money back').id, { refund_of_id: null }));
    unwrap(services.expenses.update(expenseOf('Money back').id, { category_id: groceries.id }));
    expect(shown('Money back')).toEqual(APPROVED);
  });

  it('an answered expense linked by hand to an undone record is deleted with its answer', () => {
    const setup = reviewsSetup();
    const { services, approved, save, answer, undo, expenseOf, shown, later, tx } = setup;
    approved({ bank_description: 'Shoes', date: '2026-02-20' });
    approved({ bank_description: 'Money back', original_amount: 4 });
    save({ periods: [MARCH] });
    answer('Money back', VACATION);
    later();
    unwrap(services.refunds.link('expenses', expenseOf('Money back').id, expenseOf('Shoes').id));

    expect(undo(['Shoes'])).toMatchObject({ undone: 0, kept: 1 });
    expect(services.approvals.undoCounts([tx('Shoes'), tx('Money back')], { edited: true })).toMatchObject({
      undone: 2,
      linked: 0,
      recategorized: 0,
    });
    expect(undo(['Shoes'], { edited: true })).toMatchObject({
      undone: 2,
      linked: 1,
      edited: 1,
      recategorized: 0,
      records: [{ table: 'expenses', count: 2 }],
    });

    expect(services.expenses.list({ size: 10 }).items).toEqual([]);
    expect([shown('Shoes')[0], shown('Money back')[0]]).toEqual(['pending', 'pending']);
    expect(of(setup, 'Money back')).toBeNull();
  });
});
