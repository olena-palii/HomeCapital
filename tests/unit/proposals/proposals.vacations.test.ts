import { describe, expect, it } from 'vitest';
import type { RuleInput } from '@services';
import { builtInSetup, unwrap } from './helpers';
import type { FileRow } from './helpers';

/**
 * `builtInSetup` with the category Vacation, the result of Vacations, which applies to Groceries from 2026-03-01 to
 * 2026-03-14, and the Sure rule `Shop`: description contains `shop`, Expense of Groceries.
 */
function vacationsSetup() {
  const base = builtInSetup();
  const { services, groceries, mono } = base;
  const vacation = unwrap(services.categories.create({ name: 'Vacation' }));
  const rule = services.rules.list({ size: 100 }).items.find((each) => each.kind === 'vacation');
  if (!rule) throw new Error('No rule Vacations');
  /** Changes Vacations. */
  const set = (patch: Record<string, unknown>) => unwrap(services.rules.update(rule.id, patch as never));
  set({
    category_id: vacation.id,
    category_ids: [groceries.id],
    periods: [{ date_from: '2026-03-01', date_to: '2026-03-14' }],
  });
  /** Stores a rule: by default `Shop`, description contains `shop`, Expense of Groceries, Sure. */
  const addRule = (values: Partial<RuleInput> = {}) =>
    unwrap(
      services.rules.create({
        name: 'Shop',
        conditions: [{ field: 'description', operator: 'contains', values: ['shop'] }],
        results: [{ action: 'create', table: 'expenses', category_id: groceries.id }],
        level: 'sure',
        ...values,
      }),
    );
  /** Imports rows of Black, each with a description and a date. */
  const rows = (...items: [description: string, date: string, more?: FileRow][]) =>
    base.file(
      mono,
      items.map(([bank_description, date, more]) => ({ bank_description, date, ...more })),
    );
  /** The labels of the matches of the transaction of this description, in their order. */
  const options = (description: string) => base.proposalOf(description)?.matches.map((match) => match.label);
  /** Vacations as the list of rules gives it. */
  const listed = () => services.rules.get(rule.id);
  return { ...base, vacation, rule, set, addRule, rows, options, listed };
}

describe('ProposalService: Vacations', () => {
  it('a transaction dated within a period, with a Sure proposal of an expense of a chosen category, gets a Choice of the result category first and its own category second', () => {
    const { addRule, rows, shown, options } = vacationsSetup();
    addRule();
    rows(['Shop on the beach', '2026-03-03']);

    expect(shown('Shop on the beach')).toEqual(['2 options', 'choice']);
    expect(options('Shop on the beach')).toEqual(['Expense · Vacation', 'Expense · Groceries']);
  });

  it('the same transaction dated a day before the first date or a day after the last date keeps its Sure proposal, and one dated on the first or on the last date gets the Choice', () => {
    const { addRule, rows, shown } = vacationsSetup();
    addRule();
    rows(
      ['Shop before', '2026-02-28'],
      ['Shop first', '2026-03-01'],
      ['Shop last', '2026-03-14'],
      ['Shop after', '2026-03-15'],
    );

    expect(shown('Shop before')).toEqual(['Expense · Groceries', 'sure']);
    expect(shown('Shop first')).toEqual(['2 options', 'choice']);
    expect(shown('Shop last')).toEqual(['2 options', 'choice']);
    expect(shown('Shop after')).toEqual(['Expense · Groceries', 'sure']);
  });

  it('a proposal of a category that is not chosen, of an income, and of a transfer stays as it is', () => {
    const { subscriptions, salary, privat, addRule, rows, file, shown } = vacationsSetup();
    addRule({
      name: 'Film',
      conditions: [{ field: 'description', operator: 'contains', values: ['film'] }],
      results: [{ action: 'create', table: 'expenses', category_id: subscriptions.id }],
    });
    addRule({
      name: 'Pay',
      conditions: [{ field: 'description', operator: 'contains', values: ['pay'] }],
      results: [{ action: 'create', table: 'incomes', income_category_id: salary.id }],
    });
    rows(
      ['Film', '2026-03-03'],
      ['Pay', '2026-03-03', { original_amount: 900 }],
      ['To card', '2026-03-04', { original_amount: -250 }],
    );
    file(privat, [
      { bank_description: 'From black', date: '2026-03-04', original_amount: 250, account_number: '11112222' },
    ]);

    expect(shown('Film')).toEqual(['Expense · Subscriptions', 'sure']);
    expect(shown('Pay')).toEqual(['Income · Salary', 'sure']);
    expect(shown('To card')).toEqual(['Transfer to Privat Card', 'sure']);
  });

  it('a Suggestion of a chosen category becomes a Choice, and a Choice of two categories gets the result category as a third option, the first', () => {
    const { groceries, subscriptions, set, addRule, rows, shown, options } = vacationsSetup();
    set({ category_ids: [groceries.id, subscriptions.id] });
    addRule({ level: 'suggestion' });
    addRule({
      name: 'Market',
      conditions: [{ field: 'description', operator: 'contains', values: ['market'] }],
      results: [
        { action: 'create', table: 'expenses', category_id: subscriptions.id },
        { action: 'create', table: 'expenses', category_id: groceries.id },
      ],
    });
    rows(['Shop', '2026-03-03'], ['Market', '2026-03-03']);

    expect(shown('Shop')).toEqual(['2 options', 'choice']);
    expect(shown('Market')).toEqual(['3 options', 'choice']);
    expect(options('Market')).toEqual(['Expense · Vacation', 'Expense · Subscriptions', 'Expense · Groceries']);
  });

  it('a rule that already gives the result category gets no option, and stays Sure', () => {
    const { vacation, groceries, set, addRule, rows, shown } = vacationsSetup();
    set({ category_ids: [groceries.id, vacation.id] });
    addRule({
      name: 'Hotel',
      conditions: [{ field: 'description', operator: 'contains', values: ['hotel'] }],
      results: [{ action: 'create', table: 'expenses', category_id: vacation.id }],
    });
    rows(['Hotel', '2026-03-03']);

    expect(shown('Hotel')).toEqual(['Expense · Vacation', 'sure']);
  });

  it('two rules that agree on a chosen category both get the option and give one Choice of two, not a Conflict', () => {
    const { addRule, rows, shown, proposalOf } = vacationsSetup();
    addRule();
    addRule({ name: 'Beach', conditions: [{ field: 'description', operator: 'contains', values: ['beach'] }] });
    rows(['Shop on the beach', '2026-03-03']);

    expect(shown('Shop on the beach')).toEqual(['2 options', 'choice']);
    expect(proposalOf('Shop on the beach')?.matches.map((match) => match.rules.map((rule) => rule.name))).toEqual([
      ['Beach', 'Built-in: Vacations', 'Shop', 'Built-in: Vacations'],
      ['Beach', 'Shop'],
    ]);
  });

  it('the option is covered with its rule: a rule of a higher priority that gives another category leaves no Choice', () => {
    const { subscriptions, addRule, rows, shown } = vacationsSetup();
    addRule();
    addRule({
      name: 'Beach',
      conditions: [{ field: 'description', operator: 'contains', values: ['beach'] }],
      results: [{ action: 'create', table: 'expenses', category_id: subscriptions.id }],
      priority: 5,
    });
    rows(['Shop on the beach', '2026-03-03']);

    expect(shown('Shop on the beach')).toEqual(['Expense · Subscriptions', 'sure']);
  });

  it('the rule gives nothing while it is disabled, has no result category, no chosen category, or no period', () => {
    const { vacation, groceries, set, addRule, rows, shown } = vacationsSetup();
    addRule();
    rows(['Shop', '2026-03-03']);
    const sure = ['Expense · Groceries', 'sure'];
    const choice = ['2 options', 'choice'];
    const period = { date_from: '2026-03-01', date_to: '2026-03-14' };

    set({ enabled: false });
    expect(shown('Shop')).toEqual(sure);
    set({ enabled: true });
    expect(shown('Shop')).toEqual(choice);
    set({ category_id: null });
    expect(shown('Shop')).toEqual(sure);
    set({ category_id: vacation.id, category_ids: [] });
    expect(shown('Shop')).toEqual(sure);
    set({ category_ids: [groceries.id], periods: [] });
    expect(shown('Shop')).toEqual(sure);
    set({ periods: [period] });
    expect(shown('Shop')).toEqual(choice);
  });

  it('a transaction the conditions of Vacations do not fit keeps its Sure proposal within a period', () => {
    const { set, addRule, rows, shown } = vacationsSetup();
    addRule();
    set({ conditions: [{ field: 'description', operator: 'does not contain', values: ['rent'] }] });
    rows(['Shop rent', '2026-03-03'], ['Shop', '2026-03-03']);

    expect(shown('Shop rent')).toEqual(['Expense · Groceries', 'sure']);
    expect(shown('Shop')).toEqual(['2 options', 'choice']);
  });

  it('Approve of the option makes the expense with the result category, and Approve of the other option the expense with its own', () => {
    const { services, vacation, groceries, addRule, rows, tx, proposalOf } = vacationsSetup();
    addRule();
    rows(['Shop one', '2026-03-03'], ['Shop two', '2026-03-04']);
    const keyOf = (description: string, label: string) =>
      proposalOf(description)?.matches.find((match) => match.label === label)?.key;

    expect(services.proposals.approve(tx('Shop one')).ok).toBe(false);
    unwrap(services.proposals.approve(tx('Shop one'), keyOf('Shop one', 'Expense · Vacation')));
    unwrap(services.proposals.approve(tx('Shop two'), keyOf('Shop two', 'Expense · Groceries')));

    const expenses = services.expenses.list({ size: 10 }).items;
    expect(expenses.map((expense) => [expense.transaction_id, expense.category_id]).sort()).toEqual(
      [
        [tx('Shop one'), vacation.id],
        [tx('Shop two'), groceries.id],
      ].sort(),
    );
  });

  it('batchApprove leaves a transaction with the Choice of Vacations pending', () => {
    const { services, addRule, rows, tx } = vacationsSetup();
    addRule();
    rows(['Shop within', '2026-03-03'], ['Shop outside', '2026-02-20']);

    const done = unwrap(services.proposals.batchApprove([tx('Shop within'), tx('Shop outside')]));

    expect(done).toMatchObject({ approved: 1, ignored: 0, left: 1, failed: 0 });
    expect(services.transactions.statusOf(tx('Shop within'))?.status).toBe('pending');
  });

  it('of gives the option as a match with the names of the rule of the user and Built-in: Vacations', () => {
    const { vacation, rule, set, addRule, rows, proposalOf } = vacationsSetup();
    const shop = addRule();
    set({ conditions: [{ field: 'description', operator: 'does not contain', values: ['rent'] }] });
    rows(['Shop', '2026-03-03']);

    expect(proposalOf('Shop')?.matches[0]).toEqual({
      key: expect.any(String) as string,
      action: 'create',
      table: 'expenses',
      label: 'Expense · Vacation',
      level: 'choice',
      record: { category_id: vacation.id },
      rules: [
        { id: shop.id, name: 'Shop', lines: ['Description contains "shop"'] },
        { id: rule.id, name: 'Built-in: Vacations', lines: ['Description does not contain "rent"'] },
      ],
    });
  });

  it('a period added, removed, or changed gives the proposals of the transactions of its dates again', () => {
    const { set, addRule, rows, shown } = vacationsSetup();
    addRule();
    rows(['Shop march', '2026-03-03'], ['Shop january', '2026-01-25']);
    const sure = ['Expense · Groceries', 'sure'];
    const choice = ['2 options', 'choice'];
    const march = { date_from: '2026-03-01', date_to: '2026-03-14' };

    set({ periods: [march, { date_from: '2026-01-24', date_to: '2026-01-31' }] });
    expect([shown('Shop march'), shown('Shop january')]).toEqual([choice, choice]);
    set({ periods: [{ date_from: '2026-01-24', date_to: '2026-01-31' }] });
    expect([shown('Shop march'), shown('Shop january')]).toEqual([sure, choice]);
    set({ periods: [{ date_from: '2026-01-26', date_to: '2026-01-31' }] });
    expect([shown('Shop march'), shown('Shop january')]).toEqual([sure, sure]);
  });

  it('a transaction imported after the rule was set gets the Choice', () => {
    const { set, addRule, rows, shown } = vacationsSetup();
    addRule();
    set({ periods: [{ date_from: '2025-07-01', date_to: '2025-07-14' }] });
    rows(['Shop later', '2025-07-02']);

    expect(shown('Shop later')).toEqual(['2 options', 'choice']);
  });

  it('pending of Vacations counts the transactions it added an option to', () => {
    const { addRule, rows, listed } = vacationsSetup();
    addRule();
    rows(
      ['Shop one', '2026-03-03'],
      ['Shop two', '2026-03-04'],
      ['Shop outside', '2026-02-20'],
      ['Other', '2026-03-05'],
    );

    expect(listed()).toMatchObject({ pending: 2, conflicts: 0 });
  });
});
