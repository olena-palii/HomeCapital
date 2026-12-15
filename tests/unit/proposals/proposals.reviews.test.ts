import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { MARCH, byHand, reviewsSetup, unwrap } from '../approvals/helpers';
import type { ReviewsSetup } from '../approvals/helpers';

beforeEach(() => vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-06-15T10:00:00Z') }));
afterEach(() => vi.useRealTimers());

const CHOICE = ['pending', '2 options', 'choice'];
const APPROVED = ['approved', null, null];

/** A vacation of January 2026, outside `MARCH`. */
const JANUARY = { date_from: '2026-01-10', date_to: '2026-01-20' };

/** The listed status and proposal of each transaction. */
const shownAll = ({ shown }: ReviewsSetup, ...descriptions: string[]) => descriptions.map(shown);

describe('ProposalService: reviews of Vacations', () => {
  it('a period added to Vacations puts an approved expense of a chosen category dated within it back on Pending, with the Choice of the result category first and its own category second, and leaves the expense as it is', () => {
    const { services, rule, approved, save, shown, proposalOf, tx, vacation, groceries, expenseOf } = reviewsSetup();
    approved('SILPO');
    unwrap(services.expenses.update(expenseOf('SILPO').id, { description: 'Picnic' }));
    const before = expenseOf('SILPO');

    save({ periods: [MARCH] });

    expect(shown('SILPO')).toEqual(CHOICE);
    expect(proposalOf('SILPO')).toMatchObject({
      label: '2 options',
      level: 'choice',
      matches: [
        {
          label: 'Expense · Vacation',
          level: 'choice',
          record: { category_id: vacation.id },
          review: 'result',
          rules: [{ id: rule.id, name: 'Built-in: Vacations', lines: [] }],
        },
        {
          label: 'Expense · Groceries',
          level: 'choice',
          record: { category_id: groceries.id },
          review: 'current',
          rules: [],
        },
      ],
    });
    expect(expenseOf('SILPO')).toEqual(before);
    expect(unwrap(services.transactionLinks.records(tx('SILPO')))).toMatchObject({ status: 'pending', remainder: 0 });
    expect(services.transactionLinks.of('expenses', before.id)).toMatchObject({ status: 'pending' });
  });

  it('Approve of the result category changes only the category of the expense, which keeps its id and its description, and the transaction is approved', () => {
    const { services, approved, save, answer, shown, options, vacation, expenseOf, later } = reviewsSetup();
    approved('SILPO');
    unwrap(services.expenses.update(expenseOf('SILPO').id, { description: 'Picnic' }));
    save({ periods: [MARCH] });
    const before = expenseOf('SILPO');
    later();

    const done = answer('SILPO', 'Expense · Vacation');

    expect(done).toMatchObject({ status: 'approved', approved: 1, approval_id: expect.any(Number) as number });
    const { updated_at, ...after } = expenseOf('SILPO');
    expect(after).toEqual({ ...after, ...before, category_id: vacation.id, updated_at: undefined });
    expect(updated_at).not.toBe(before.updated_at);
    expect(shown('SILPO')).toEqual(APPROVED);
    expect(options('SILPO')).toBeUndefined();
    expect(services.expenses.list({ size: 10 }).items).toHaveLength(1);
  });

  it('Approve of the current category does not write the expense, and the next save of Vacations does not ask again', () => {
    const { approved, save, answer, shown, expenseOf, later } = reviewsSetup();
    approved('SILPO');
    save({ periods: [MARCH] });
    const before = expenseOf('SILPO');
    later();

    expect(answer('SILPO', 'Expense · Groceries')).toMatchObject({ status: 'approved', approved: 1 });

    expect(expenseOf('SILPO')).toEqual(before);
    expect(shown('SILPO')).toEqual(APPROVED);
    expect(save({ periods: [MARCH, JANUARY] })).toBe(0);
    expect(shown('SILPO')).toEqual(APPROVED);
  });

  it('an expense outside the period, of a category that is not chosen, with the result category already, one a condition of Vacations does not fit, a linked refund, and a transaction of several records stay approved', () => {
    const setup = reviewsSetup();
    const { services, approved, save, spend, tx, vacation, subscriptions, groceries, expenseOf } = setup;
    approved({ bank_description: 'Later', date: '2026-03-12' }, 'Netflix', 'Hotel', 'Rent', 'SILPO');
    unwrap(services.expenses.update(expenseOf('Netflix').id, { category_id: subscriptions.id }));
    unwrap(services.expenses.update(expenseOf('Hotel').id, { category_id: vacation.id }));
    spend({ bank_description: 'Money back', original_amount: 4 }, 'Receipt');
    const refund = byHand(setup, 'Money back', 'expenses', { category_id: groceries.id });
    unwrap(services.refunds.link('expenses', refund.id, expenseOf('SILPO').id));
    byHand(setup, 'Receipt', 'expenses', { original_amount: 7, category_id: groceries.id });
    byHand(setup, 'Receipt', 'expenses', { original_amount: 3, category_id: groceries.id });

    const reviews = save({
      category_ids: [groceries.id, vacation.id],
      periods: [MARCH],
      conditions: [{ field: 'description', operator: 'does not contain', values: ['rent'] }],
    });

    expect(reviews).toBe(1);
    expect(setup.shown('SILPO')).toEqual(CHOICE);
    expect(shownAll(setup, 'Later', 'Netflix', 'Hotel', 'Rent', 'Money back', 'Receipt')).toEqual(
      Array(6).fill(APPROVED),
    );
    expect(services.proposals.of(tx('Receipt'))).toEqual({ ok: true, data: null });
  });

  it('an expense made by New record, and one whose category the user changed, come back too', () => {
    const setup = reviewsSetup();
    const { services, approved, spend, save, groceries, subscriptions, expenseOf } = setup;
    spend('Shoes');
    byHand(setup, 'Shoes', 'expenses', { category_id: groceries.id });
    approved('Cafe');
    unwrap(services.expenses.update(expenseOf('Cafe').id, { category_id: subscriptions.id }));
    unwrap(services.expenses.update(expenseOf('Cafe').id, { category_id: groceries.id }));

    expect(save({ periods: [MARCH] })).toBe(2);

    expect(shownAll(setup, 'Shoes', 'Cafe')).toEqual([CHOICE, CHOICE]);
  });

  it('an expense approved while Vacations already fitted it is not asked about, when another period is added', () => {
    const setup = reviewsSetup();
    const { save, spend, ruleFor, answer, groceries } = setup;
    save({ periods: [MARCH] });
    spend('SILPO', 'Shoes', { bank_description: 'ATB', date: '2026-01-12' });
    ruleFor('SILPO');
    ruleFor('ATB');
    // The Choice of a pending transaction, as the user had it.
    answer('SILPO', 'Expense · Groceries');
    byHand(setup, 'Shoes', 'expenses', { category_id: groceries.id });
    setup.approve('ATB');

    expect(save({ periods: [MARCH, JANUARY] })).toBe(1);

    expect(shownAll(setup, 'SILPO', 'Shoes', 'ATB')).toEqual([APPROVED, APPROVED, CHOICE]);
  });

  it('an expense made again while its review is open is not asked about, as the user had the choice then', () => {
    const setup = reviewsSetup();
    const { services, approved, save, answer, groceries, expenseOf } = setup;
    approved('SILPO', 'ATB');
    save({ periods: [MARCH] });

    unwrap(services.expenses.delete(expenseOf('SILPO').id));
    unwrap(services.expenses.delete(expenseOf('ATB').id));
    expect(setup.options('SILPO')).toEqual(['Expense · Vacation', 'Expense · Groceries']);
    answer('SILPO', 'Expense · Groceries');
    byHand(setup, 'ATB', 'expenses', { category_id: groceries.id });

    expect(shownAll(setup, 'SILPO', 'ATB')).toEqual([APPROVED, APPROVED]);
  });

  it('a longer period, a category added, a condition removed, and the rule enabled again bring back what they fit now', () => {
    const setup = reviewsSetup();
    const { services, approved, save, answer, groceries, subscriptions, expenseOf } = setup;
    const condition = { field: 'description', operator: 'does not contain', values: ['rent'] };
    approved({ bank_description: 'Later', date: '2026-03-12' }, 'Netflix', 'Rent', 'SILPO');
    unwrap(services.expenses.update(expenseOf('Netflix').id, { category_id: subscriptions.id }));
    save({ periods: [MARCH], conditions: [condition] });
    answer('SILPO', 'Expense · Groceries');
    const all = ['Later', 'Netflix', 'Rent', 'SILPO'];
    expect(shownAll(setup, ...all)).toEqual(Array(4).fill(APPROVED));

    expect(save({ periods: [{ ...MARCH, date_to: '2026-03-12' }] })).toBe(1);
    expect(shownAll(setup, ...all)).toEqual([CHOICE, APPROVED, APPROVED, APPROVED]);
    expect(save({ category_ids: [groceries.id, subscriptions.id] })).toBe(1);
    expect(shownAll(setup, ...all)).toEqual([CHOICE, CHOICE, APPROVED, APPROVED]);
    expect(save({ conditions: [] })).toBe(1);
    expect(shownAll(setup, ...all)).toEqual([CHOICE, CHOICE, CHOICE, APPROVED]);
    expect(save({ enabled: false })).toBe(0);
    expect(shownAll(setup, ...all)).toEqual(Array(4).fill(APPROVED));
    expect(save({ enabled: true })).toBe(4);
    expect(shownAll(setup, ...all)).toEqual(Array(4).fill(CHOICE));
  });

  it('a review ends when the period is removed or shortened, the rule is disabled, or the expense gets a category outside the rule; an expense already answered keeps its category', () => {
    const setup = reviewsSetup();
    const { services, approved, save, answer, vacation, subscriptions, expenseOf } = setup;
    approved('SILPO', 'ATB', { bank_description: 'Cafe', date: '2026-03-08' });
    const open = () => save({ periods: [MARCH] });

    expect(open()).toBe(3);
    answer('ATB', 'Expense · Vacation');
    save({ periods: [{ ...MARCH, date_to: '2026-03-05' }] });
    expect(shownAll(setup, 'SILPO', 'ATB', 'Cafe')).toEqual([CHOICE, APPROVED, APPROVED]);
    save({ periods: [] });
    expect(shownAll(setup, 'SILPO', 'ATB', 'Cafe')).toEqual([APPROVED, APPROVED, APPROVED]);
    expect(expenseOf('ATB').category_id).toBe(vacation.id);

    expect(open()).toBe(2);
    save({ enabled: false });
    expect(setup.shown('SILPO')).toEqual(APPROVED);
    save({ enabled: true });
    expect(setup.shown('SILPO')).toEqual(CHOICE);
    unwrap(services.expenses.update(expenseOf('SILPO').id, { category_id: subscriptions.id }));
    expect(setup.shown('SILPO')).toEqual(APPROVED);
    expect(setup.proposalOf('SILPO')).toBeNull();
  });

  it('the refunds linked to an answered expense take its new category', () => {
    const setup = reviewsSetup();
    const { services, approved, save, spend, answer, vacation, groceries, expenseOf } = setup;
    approved('SILPO');
    spend({ bank_description: 'Money back', original_amount: 4 });
    const refund = byHand(setup, 'Money back', 'expenses', { category_id: groceries.id });
    unwrap(services.refunds.link('expenses', refund.id, expenseOf('SILPO').id));
    save({ periods: [MARCH] });

    answer('SILPO', 'Expense · Vacation');

    expect(services.expenses.get(refund.id)?.category_id).toBe(vacation.id);
  });

  it('batchApprove of Sure proposals and auto approval leave an open review', () => {
    const setup = reviewsSetup();
    const { services, approved, save, spend, ruleFor, batch, tx } = setup;
    approved('SILPO');
    save({ periods: [MARCH] });
    spend({ bank_description: 'ATB', date: '2026-02-20' });
    ruleFor('ATB');

    expect(batch('SILPO', 'ATB')).toMatchObject({ approved: 1, left: 1, failed: 0 });
    expect(setup.shown('SILPO')).toEqual(CHOICE);

    const rule = services.rules.list({ search: 'Rule SILPO' }).items[0];
    expect(unwrap(services.proposals.saveRule(rule.id, { auto_approve: true }))).toMatchObject({
      saved: true,
      auto_approved: null,
    });
    spend('Other');
    expect(setup.shown('SILPO')).toEqual(CHOICE);
    expect(services.approvals.of(tx('SILPO'))).toMatchObject({ rules: ['Rule SILPO'] });
  });

  it('the shared proposals join a review with pending transactions of the same option, and their Approve answers it and makes the others', () => {
    const setup = reviewsSetup();
    const { services, approved, save, spend, ruleFor, tx, vacation, groceries, expenseOf } = setup;
    approved('SILPO', 'ATB');
    save({ periods: [MARCH] });
    spend('Cafe', 'Bar');
    ruleFor('Cafe');
    ruleFor('Bar');
    const first = [tx('SILPO'), tx('Cafe')];
    const shared = services.proposals.shared(first);
    expect(shared.map((each) => each.label)).toEqual(['Expense · Groceries', 'Expense · Vacation']);

    const done = unwrap(services.proposals.batchApprove(first, shared[1].key));
    expect(done).toMatchObject({ approved: 2, ignored: 0, left: 0, failed: 0 });
    expect([expenseOf('SILPO').category_id, expenseOf('Cafe').category_id]).toEqual([vacation.id, vacation.id]);

    const kept = unwrap(services.proposals.batchApprove([tx('ATB'), tx('Bar')], shared[0].key));
    expect(kept).toMatchObject({ approved: 2, left: 0, failed: 0 });
    expect([expenseOf('ATB').category_id, expenseOf('Bar').category_id]).toEqual([groceries.id, groceries.id]);
    expect(shownAll(setup, 'SILPO', 'ATB', 'Cafe', 'Bar')).toEqual(Array(4).fill(APPROVED));
    expect(services.expenses.list({ size: 10 }).items).toHaveLength(4);
  });

  it('the save of Vacations answers how many reviews it opened, and the save of any other rule 0', () => {
    const { services, approved, save, groceries } = reviewsSetup();
    approved('SILPO', 'ATB');

    expect(save({ periods: [MARCH] })).toBe(2);
    expect(save({ periods: [MARCH] })).toBe(0);
    const other = unwrap(
      services.proposals.saveRule(null, {
        name: 'Other',
        conditions: [{ field: 'description', operator: 'contains', values: ['other'] }],
        results: [{ action: 'create', table: 'expenses', category_id: groceries.id }],
      }),
    );
    expect(other).toMatchObject({ saved: true, reviews: 0 });
  });

  it('a save of Vacations that would open reviews stores nothing until the user confirms it, and answers how many it would open', () => {
    const { services, rule, approved, save, shown, groceries } = reviewsSetup();
    approved('SILPO', 'ATB');
    const patch = { periods: [MARCH] };

    expect(unwrap(services.proposals.saveRule(rule.id, patch))).toEqual({
      saved: false,
      approves: 0,
      ignores: 0,
      reviews: 2,
    });
    expect(services.rules.get(rule.id)?.periods).toEqual([]);
    expect([shown('SILPO'), shown('ATB')]).toEqual([APPROVED, APPROVED]);

    expect(unwrap(services.proposals.saveRule(rule.id, patch, { confirmed: true }))).toMatchObject({
      saved: true,
      reviews: 2,
    });
    expect(shown('SILPO')).toEqual(CHOICE);
    // A save that opens nothing is stored without asking.
    expect(unwrap(services.proposals.saveRule(rule.id, { category_ids: [groceries.id] }))).toMatchObject({
      saved: true,
      reviews: 0,
    });
    expect(save({ periods: [] })).toBe(0);
  });

  it('the import of a rules file that changes Vacations brings back what it fits', () => {
    const { services, approved, shown } = reviewsSetup();
    approved('SILPO');
    const file = (JSON.parse(services.rules.toFile()) as Record<string, unknown>[]).map((rule) =>
      rule.kind === 'vacation' ? { ...rule, periods: [MARCH] } : rule,
    );

    unwrap(services.rules.importFile(JSON.stringify(file), { replace: true }));

    expect(shown('SILPO')).toEqual(CHOICE);
  });
});
