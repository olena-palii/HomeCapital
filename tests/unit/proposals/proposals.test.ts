import { describe, expect, it } from 'vitest';
import { HEADER, importInto, row } from '../transactions/helpers';
import { proposalsSetup, unwrap } from './helpers';

describe('ProposalService', () => {
  it('a pending transaction a rule fits has the proposal of the rule, with the lines of its conditions and its name', () => {
    const { mono, food, addRule, proposalOf } = proposalsSetup();
    const rule = addRule({
      name: 'Groceries at Monobank',
      conditions: [
        { field: 'description', operator: 'contains', values: ['GROCERIES'] },
        { field: 'institution', operator: 'is one of', values: [mono.id] },
      ],
      level: 'sure',
    });

    expect(proposalOf('Groceries')).toEqual({
      label: 'Expense · Food',
      level: 'sure',
      matches: [
        {
          key: expect.any(String) as string,
          action: 'create',
          table: 'expenses',
          label: 'Expense · Food',
          level: 'sure',
          record: { category_id: food.id },
          rules: [
            {
              id: rule.id,
              name: 'Groceries at Monobank',
              lines: ['Description contains "GROCERIES"', 'Institution is one of "Monobank"'],
            },
          ],
        },
      ],
    });
  });

  it('a transaction no rule fits has no proposal and the level Unmatched', () => {
    const { addRule, proposalOf } = proposalsSetup();
    addRule();

    expect(proposalOf('Purchase')).toEqual({ label: null, level: 'unmatched', matches: [] });
  });

  it('two rules with one result give one match that names both, Sure when either is Sure', () => {
    const { addRule, proposalOf } = proposalsSetup();
    addRule({ name: 'By description' });
    addRule({ name: 'By amount', conditions: [{ field: 'amount', operator: 'equals', values: [-45] }], level: 'sure' });

    const proposal = proposalOf('Groceries');

    expect(proposal).toMatchObject({ label: 'Expense · Food', level: 'sure' });
    expect(proposal?.matches).toHaveLength(1);
    expect(proposal?.matches[0].level).toBe('sure');
    expect(proposal?.matches[0].rules.map((rule) => rule.name)).toEqual(['By amount', 'By description']);
  });

  it('two rules with different results give Several matches, a Conflict, whatever their levels', () => {
    const { addRule, proposalOf } = proposalsSetup();
    addRule({ level: 'sure' });
    addRule({
      name: 'Zero or less',
      conditions: [{ field: 'amount', operator: 'less than', values: [0] }],
      action: 'ignore',
      level: 'sure',
    });

    const proposal = proposalOf('Groceries');

    expect(proposal).toMatchObject({ label: 'Several matches', level: 'conflict' });
    expect(proposal?.matches.map((match) => match.label)).toEqual(['Expense · Food', 'Ignore']);
  });

  it('a rule with several results gives a Choice labeled 3 options, with a match per result in the order of the rule', () => {
    const { services, food, tx, addRule, proposalOf } = proposalsSetup();
    const rule = addRule({
      name: 'Shop',
      results: [
        { action: 'ignore' },
        { action: 'create', table: 'expenses', category_id: food.id },
        { action: 'create', table: 'commissions' },
      ],
    });

    const proposal = proposalOf('Groceries');

    expect(proposal).toMatchObject({ label: '3 options', level: 'choice' });
    expect(proposal?.matches.map(({ label, level, rules }) => [label, level, rules.map((each) => each.id)])).toEqual([
      ['Ignore', 'choice', [rule.id]],
      ['Expense · Food', 'choice', [rule.id]],
      ['Commission · unknown', 'choice', [rule.id]],
    ]);
    expect(services.transactions.list({ id: [tx('Groceries')] }).items[0].proposal).toMatchObject({
      action: null,
      label: '3 options',
      level: 'choice',
    });
    expect(services.rules.get(rule.id)).toMatchObject({ pending: 1, conflicts: 0 });
  });

  it('rules with the same results in any order agree: one result gives Sure or Suggestion, several a Choice', () => {
    const { food, addRule, proposalOf } = proposalsSetup();
    addRule({ name: 'Food', level: 'sure' });
    addRule({ name: 'Food by amount', conditions: [{ field: 'amount', operator: 'equals', values: [-45] }] });
    expect(proposalOf('Groceries')).toMatchObject({ label: 'Expense · Food', level: 'sure' });

    addRule({
      name: 'Shop',
      conditions: [{ field: 'description', operator: 'contains', values: ['purchase'] }],
      results: [{ action: 'create', table: 'expenses', category_id: food.id }, { action: 'ignore' }],
    });
    addRule({
      name: 'Shop by amount',
      conditions: [{ field: 'amount', operator: 'equals', values: [-105] }],
      results: [{ action: 'ignore' }, { action: 'create', table: 'expenses', category_id: food.id }],
    });
    const proposal = proposalOf('Purchase');
    expect(proposal).toMatchObject({ label: '2 options', level: 'choice' });
    expect(proposal?.matches.map((match) => [match.label, match.rules.map((rule) => rule.name)])).toEqual([
      ['Expense · Food', ['Shop', 'Shop by amount']],
      ['Ignore', ['Shop', 'Shop by amount']],
    ]);
  });

  it('rules whose results differ give a Conflict, even when each offers a choice, with a match per different result', () => {
    const { services, food, addRule, proposalOf } = proposalsSetup();
    const shop = addRule({
      name: 'Shop',
      results: [{ action: 'create', table: 'expenses', category_id: food.id }, { action: 'ignore' }],
    });
    addRule({
      name: 'Taxes',
      conditions: [{ field: 'amount', operator: 'less than', values: [0] }],
      results: [{ action: 'ignore' }, { action: 'create', table: 'taxes' }],
    });
    addRule({ name: 'Food', conditions: [{ field: 'amount', operator: 'equals', values: [-45] }], level: 'sure' });

    const proposal = proposalOf('Groceries');

    expect(proposal).toMatchObject({ label: 'Several matches', level: 'conflict' });
    expect(proposal?.matches.map(({ label, level, rules }) => [label, level, rules.map((rule) => rule.name)])).toEqual([
      ['Expense · Food', 'sure', ['Food', 'Shop']],
      ['Ignore', 'choice', ['Shop', 'Taxes']],
      ['Tax · unknown, unknown', 'choice', ['Taxes']],
    ]);
    expect(services.rules.get(shop.id)).toMatchObject({ pending: 1, conflicts: 1 });
  });

  it('a fee whose description names a shop takes the proposal of the fee rule at 50, not of the shop rule at 0, and is no Conflict', () => {
    const { services, mono, black, addRule, proposalOf } = proposalsSetup();
    importInto(services, mono.id, black.id, [
      [...HEADER, 'bank_transaction_type'],
      [...row({ bank_description: 'Groceries market', original_amount: '-2', bank_transaction_id: 'F1' }), 'Fee'],
    ]);
    addRule({ name: 'Shop' });
    const fees = addRule({
      name: 'Fees',
      conditions: [{ field: 'transaction_type', operator: 'is', values: ['Fee'] }],
      action: 'create',
      table: 'commissions',
      priority: 50,
    });

    const proposal = proposalOf('Groceries market');

    expect(proposal).toMatchObject({ label: 'Commission · unknown', level: 'suggestion' });
    expect(proposal?.matches.map((match) => [match.label, match.rules.map((rule) => rule.id)])).toEqual([
      ['Commission · unknown', [fees.id]],
    ]);
  });

  it('a rule at 10 with one result covers a rule at 0 with several: no Choice', () => {
    const { food, addRule, proposalOf } = proposalsSetup();
    addRule({
      name: 'Shop',
      conditions: [{ field: 'description', operator: 'contains', values: ['purchase'] }],
      results: [{ action: 'create', table: 'expenses', category_id: food.id }, { action: 'ignore' }],
    });
    const narrow = addRule({
      name: 'Shop large',
      conditions: [{ field: 'amount', operator: 'less than', values: [-100] }],
      action: 'ignore',
      priority: 10,
    });

    const proposal = proposalOf('Purchase');

    expect(proposal).toMatchObject({ label: 'Ignore', level: 'suggestion' });
    expect(proposal?.matches.map((match) => [match.label, match.rules.map((rule) => rule.id)])).toEqual([
      ['Ignore', [narrow.id]],
    ]);
  });

  it('two rules at the highest priority that disagree are a Conflict, whatever the rules of a lower priority say', () => {
    const { addRule, proposalOf } = proposalsSetup();
    addRule({ name: 'Food', priority: 10 });
    addRule({
      name: 'Money out',
      conditions: [{ field: 'amount', operator: 'less than', values: [0] }],
      action: 'ignore',
      priority: 10,
    });
    addRule({
      name: 'General',
      conditions: [{ field: 'amount', operator: 'equals', values: [-45] }],
      action: 'ignore',
      level: 'sure',
    });

    const proposal = proposalOf('Groceries');

    expect(proposal).toMatchObject({ label: 'Several matches', level: 'conflict' });
    expect(proposal?.matches.map((match) => [match.label, match.rules.map((rule) => rule.name)])).toEqual([
      ['Expense · Food', ['Food']],
      ['Ignore', ['Money out']],
    ]);
  });

  it('a transaction of 0 that a shop rule fits is Ignore by a rule of amount equals 0 at 100', () => {
    const { addRule, proposalOf } = proposalsSetup();
    addRule({ name: 'Card shop', conditions: [{ field: 'description', operator: 'contains', values: ['card'] }] });
    addRule({
      name: 'Zero amount',
      conditions: [{ field: 'amount', operator: 'equals', values: [0] }],
      action: 'ignore',
      level: 'sure',
      priority: 100,
    });

    expect(proposalOf('Card check')).toMatchObject({ label: 'Ignore', level: 'sure', matches: [{ label: 'Ignore' }] });
  });

  it('disabling the rule of the higher priority brings the rule of the lower one back', () => {
    const { services, addRule, proposalOf } = proposalsSetup();
    addRule({ name: 'Shop', level: 'sure' });
    const higher = addRule({
      name: 'Money out',
      conditions: [{ field: 'amount', operator: 'less than', values: [0] }],
      action: 'ignore',
      priority: 10,
    });
    expect(proposalOf('Groceries')).toMatchObject({ label: 'Ignore' });

    unwrap(services.rules.update(higher.id, { enabled: false }));

    expect(proposalOf('Groceries')).toMatchObject({ label: 'Expense · Food', level: 'sure' });
  });

  it('pending and conflicts of a rule count only the transactions it counts for: a covered rule shows 0, and the rule that covers it counts them', () => {
    const { services, addRule } = proposalsSetup();
    const shop = addRule({ name: 'Shop' });
    const covering = addRule({
      name: 'Money out',
      conditions: [{ field: 'amount', operator: 'equals', values: [-45] }],
      action: 'ignore',
      priority: 10,
    });
    const disagreeing = addRule({
      name: 'Taxes',
      conditions: [{ field: 'amount', operator: 'equals', values: [-45] }],
      action: 'create',
      table: 'taxes',
      priority: 10,
    });

    expect(services.rules.get(shop.id)).toMatchObject({ pending: 0, conflicts: 0 });
    expect(services.rules.get(covering.id)).toMatchObject({ pending: 1, conflicts: 1 });
    expect(services.rules.get(disagreeing.id)).toMatchObject({ pending: 1, conflicts: 1 });
  });

  it('an approved, an ignored, and a pending transaction with a record have no proposal', () => {
    const { services, food, tx, addRule, link, proposalOf } = proposalsSetup();
    addRule({ conditions: [{ field: 'amount', operator: 'is not empty', values: [] }] });
    link('Groceries', 'expenses', { original_amount: 45, category_id: food.id });
    unwrap(services.transactions.ignore([tx('Card check')]));
    link('Purchase', 'expenses', { original_amount: 5, category_id: food.id });

    expect(proposalOf('Groceries')).toBeNull();
    expect(proposalOf('Card check')).toBeNull();
    expect(proposalOf('Purchase')).toBeNull();
    expect(proposalOf('To savings')).toMatchObject({ level: 'suggestion' });
  });

  it('a transaction whose only record is deleted, and a restored one, have their proposal again', () => {
    const { services, food, tx, addRule, link, proposalOf } = proposalsSetup();
    addRule({ conditions: [{ field: 'amount', operator: 'is not empty', values: [] }] });
    const expense = link('Groceries', 'expenses', { original_amount: 45, category_id: food.id });
    unwrap(services.transactions.ignore([tx('Card check')]));

    unwrap(services.expenses.delete(expense.id));
    services.transactions.restore([tx('Card check')]);

    expect(proposalOf('Groceries')).toMatchObject({ label: 'Expense · Food' });
    expect(proposalOf('Card check')).toMatchObject({ label: 'Expense · Food' });
  });

  it('a write of another page changes the proposals and the counts of the rules: a category renamed, a record deleted', () => {
    const { services, food, tx, addRule, proposalOf } = proposalsSetup();
    const rule = addRule({ level: 'sure' });
    const pending = () => services.rules.list({ kind: ['custom'] }).items.find((each) => each.id === rule.id)?.pending;
    expect(proposalOf('Groceries')).toMatchObject({ label: 'Expense · Food' });
    expect(pending()).toBe(1);

    unwrap(services.categories.update(food.id, { name: 'Meals' }));
    expect(proposalOf('Groceries')).toMatchObject({ label: 'Expense · Meals' });

    unwrap(services.proposals.approve(tx('Groceries')));
    expect(proposalOf('Groceries')).toBeNull();
    expect(pending()).toBe(0);

    const [expense] = services.expenses.list({}).items;
    unwrap(services.expenses.delete(expense.id));
    expect(proposalOf('Groceries')).toMatchObject({ label: 'Expense · Meals' });
    expect(pending()).toBe(1);
  });

  it('a rule added, changed, enabled, disabled, deleted, or imported changes the proposals of stored transactions, and a disabled rule gives no candidate', () => {
    const { services, addRule, proposalOf } = proposalsSetup();
    const level = () => proposalOf('Salary')?.level;
    expect(level()).toBe('unmatched');

    const rule = addRule({
      name: 'Salary',
      conditions: [{ field: 'description', operator: 'is', values: ['salary'] }],
    });
    expect(level()).toBe('suggestion');
    unwrap(services.rules.update(rule.id, { level: 'sure' }));
    expect(level()).toBe('sure');
    unwrap(services.rules.update(rule.id, { conditions: [{ field: 'amount', operator: 'less than', values: [0] }] }));
    expect(level()).toBe('unmatched');
    expect(proposalOf('Groceries')?.level).toBe('sure');
    unwrap(services.rules.update(rule.id, { enabled: false }));
    expect(proposalOf('Groceries')?.level).toBe('unmatched');
    expect(services.rules.get(rule.id)).toMatchObject({ pending: 0, conflicts: 0 });
    unwrap(services.rules.update(rule.id, { enabled: true }));
    expect(proposalOf('Groceries')?.level).toBe('sure');
    unwrap(services.rules.delete(rule.id));
    expect(proposalOf('Groceries')?.level).toBe('unmatched');

    unwrap(
      services.rules.importFile(
        JSON.stringify([
          {
            name: 'Zero',
            conditions: [{ field: 'amount', operator: 'equals', values: [0] }],
            results: [{ action: 'ignore' }],
          },
        ]),
      ),
    );
    expect(proposalOf('Card check')).toMatchObject({ label: 'Ignore', level: 'suggestion' });
  });

  it('a statement import gives its transactions proposals, and a changed operation gets the proposal of its new values', () => {
    const { services, mono, black, tx, addRule, proposalOf } = proposalsSetup();
    addRule({ name: 'Big', conditions: [{ field: 'amount', operator: 'less than', values: [-100] }], level: 'sure' });

    importInto(services, mono.id, black.id, [
      HEADER,
      row({ bank_description: 'Card', original_amount: '-50', bank_transaction_id: 'TX-9' }),
    ]);
    expect(proposalOf('Card')?.level).toBe('unmatched');
    importInto(services, mono.id, black.id, [
      HEADER,
      row({ bank_description: 'Card', original_amount: '-150', bank_transaction_id: 'TX-9' }),
    ]);

    expect(proposalOf('Card')).toMatchObject({ label: 'Expense · Food', level: 'sure' });
    expect(services.transactions.list({ id: [tx('Card')] }).items[0].original_amount).toBe(-150);
  });

  it('the undo of a statement import leaves no candidate of its transactions', () => {
    const { services, mono, black, addRule } = proposalsSetup();
    const rule = addRule({ name: 'Card', conditions: [{ field: 'description', operator: 'is', values: ['card'] }] });
    const imported = importInto(services, mono.id, black.id, [HEADER, row({ bank_description: 'Card' })]);
    expect(services.rules.get(rule.id)?.pending).toBe(1);

    unwrap(services.statementImports.batchDelete([imported.statement_import_id as number]));

    expect(services.rules.get(rule.id)?.pending).toBe(0);
  });

  it('a rules file gives every transaction the proposals of all its rules, also with replace and through importNew', () => {
    const { services, addRule, proposalOf } = proposalsSetup();
    addRule({ name: 'Salary', conditions: [{ field: 'description', operator: 'is', values: ['none'] }] });
    const rule = (name: string, description: string, values: Record<string, unknown> = {}) => ({
      name,
      conditions: [{ field: 'description', operator: 'is', values: [description] }],
      results: [{ action: 'create', table: 'expenses', category: 'Food' }],
      ...values,
    });
    const file = JSON.stringify([
      rule('Groceries', 'groceries', { level: 'sure' }),
      rule('Purchase', 'purchase'),
      rule('Purchase ignored', 'purchase', { results: [{ action: 'ignore' }] }),
      rule('Salary', 'salary', { results: [{ action: 'create', table: 'incomes', income_category: 'Salary' }] }),
    ]);

    expect(unwrap(services.rules.importFile(file, { replace: true }))).toMatchObject({ imported: 3, replaced: 1 });

    expect(proposalOf('Groceries')).toMatchObject({ label: 'Expense · Food', level: 'sure' });
    expect(proposalOf('Purchase')).toMatchObject({ label: 'Several matches', level: 'conflict' });
    expect(proposalOf('Salary')).toMatchObject({ label: 'Income · Salary', level: 'suggestion' });
    expect(proposalOf('To savings')).toMatchObject({ level: 'unmatched' });
    const counts = Object.fromEntries(
      services.rules.list({ kind: ['custom'] }).items.map((each) => [each.name, [each.pending, each.conflicts]]),
    );
    expect(counts).toEqual({
      Groceries: [1, 0],
      Purchase: [1, 1],
      'Purchase ignored': [1, 1],
      Salary: [1, 0],
    });

    unwrap(services.rules.batchDelete(services.rules.list({ kind: ['custom'] }).items.map((each) => each.id)));
    unwrap(services.rules.importNew(file));
    expect(proposalOf('Groceries')).toMatchObject({ label: 'Expense · Food', level: 'sure' });
    expect(proposalOf('Purchase')).toMatchObject({ level: 'conflict' });
  });

  it('a transaction the rule fits, with no other side, gets the proposal Transfer at the level of the rule', () => {
    const { addRule, proposalOf } = proposalsSetup();
    addRule({
      name: 'Savings',
      conditions: [{ field: 'description', operator: 'is', values: ['To savings'] }],
      table: 'transfers',
      transfer_type: 'transfer',
      level: 'sure',
    });
    addRule({
      name: 'Cash',
      conditions: [{ field: 'description', operator: 'is', values: ['Salary'] }],
      table: 'transfers',
      transfer_type: 'atm',
    });

    expect(proposalOf('To savings')).toMatchObject({
      label: 'Transfer',
      level: 'sure',
      matches: [{ action: 'create', table: 'transfers', label: 'Transfer', level: 'sure' }],
    });
    expect(proposalOf('Salary')).toMatchObject({ label: 'Transfer · ATM', level: 'suggestion' });
  });
});
