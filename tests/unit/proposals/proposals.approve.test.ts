import { describe, expect, it } from 'vitest';
import { HEADER, importInto, row } from '../transactions/helpers';
import { proposalsSetup, unwrap } from './helpers';

type Setup = ReturnType<typeof proposalsSetup>;

/** Imports `+25 USD Dividend AAPL` on Gold of IBKR, with the asset of the transaction. */
function dividendOf({ services, ibkr, gold }: Setup, asset = 'AAPL') {
  importInto(services, ibkr.id, gold.id, [
    [...HEADER, 'bank_asset'],
    [...row({ bank_description: `Dividend ${asset}`, original_amount: '25', original_currency: 'USD' }), asset],
  ]);
}

/** A rule of the transaction of this description only. */
const only = (description: string) => [
  { field: 'description' as const, operator: 'is' as const, values: [description] },
];

describe('ProposalService.approve', () => {
  it('Approve of an expense rule makes an expense of the whole amount with the category of the rule, and the transaction is approved', () => {
    const { services, food, tx, statusOf, addRule } = proposalsSetup();
    addRule();

    expect(unwrap(services.proposals.approve(tx('Groceries')))).toEqual({ status: 'approved' });

    expect(services.expenses.list({}).items).toMatchObject([
      { original_amount: 45, category_id: food.id, transaction_id: tx('Groceries') },
    ]);
    expect(statusOf(tx('Groceries'))).toBe('approved');
  });

  it('Approve of an income, a tax, and a commission rule makes the record with the values of the rule and the defaults of the table', () => {
    const { services, salary, black, tx, addRule } = proposalsSetup();
    addRule({ name: 'Salary', conditions: only('Salary'), table: 'incomes', income_category_id: salary.id });
    addRule({ name: 'Tax', conditions: only('Purchase'), table: 'taxes', tax_type: 'military', tax_base: 'incomes' });
    addRule({ name: 'Fee', conditions: only('To savings'), table: 'commissions', commission_type: 'banking' });

    for (const description of ['Salary', 'Purchase', 'To savings'])
      expect(unwrap(services.proposals.approve(tx(description)))).toEqual({ status: 'approved' });

    expect(services.incomes.list({}).items).toMatchObject([
      { original_amount: 800, category_id: salary.id, account_id: black.id, date: '2026-03-10' },
    ]);
    expect(services.taxes.list({}).items).toMatchObject([
      { original_amount: 105, type: 'military', base: 'incomes', withheld: false, account_id: black.id },
    ]);
    expect(services.commissions.list({}).items).toMatchObject([
      { original_amount: 300, type: 'banking', account_id: black.id },
    ]);
  });

  it('Approve of an expense rule on money in makes a refund', () => {
    const { services, tx, statusOf, addRule } = proposalsSetup();
    addRule({ conditions: only('Money back') });

    unwrap(services.proposals.approve(tx('Money back')));

    expect(services.expenses.list({}).items).toMatchObject([{ original_amount: -12 }]);
    expect(statusOf(tx('Money back'))).toBe('approved');
  });

  it('Approve of a dividend rule takes the stock whose ticker is the asset of the transaction', () => {
    const setup = proposalsSetup();
    const { services, ibkr, tx, addRule } = setup;
    unwrap(services.stocks.create({ ticker: 'AAPL', currency: 'USD' }));
    dividendOf(setup);
    addRule({ conditions: only('Dividend AAPL'), table: 'dividends' });

    expect(unwrap(services.proposals.approve(tx('Dividend AAPL')))).toEqual({ status: 'approved' });

    expect(services.dividends.list({}).items).toMatchObject([
      { original_amount: 25, stock: 'AAPL', broker_id: ibkr.id, transaction_id: tx('Dividend AAPL') },
    ]);
  });

  it('Approve of a dividend rule without such a stock answers Stock is required and makes nothing', () => {
    const setup = proposalsSetup();
    const { services, tx, statusOf, addRule } = setup;
    dividendOf(setup, 'MSFT');
    addRule({ conditions: only('Dividend MSFT'), table: 'dividends' });

    expect(services.proposals.approve(tx('Dividend MSFT'))).toMatchObject({
      ok: false,
      issues: [{ message: 'Stock is required' }],
    });
    expect(services.dividends.list({}).total).toBe(0);
    expect(services.stocks.list({}).total).toBe(0);
    expect(statusOf(tx('Dividend MSFT'))).toBe('pending');
  });

  it('Approve of Ignore ignores the transaction', () => {
    const { services, tx, statusOf, addRule } = proposalsSetup();
    addRule({ conditions: only('Card check'), action: 'ignore' });

    expect(unwrap(services.proposals.approve(tx('Card check')))).toEqual({ status: 'ignored' });
    expect(statusOf(tx('Card check'))).toBe('ignored');
  });

  it('Approve of Several matches without a rule fails with Choose one of the matches, and with a rule does what that candidate says', () => {
    const { services, tx, statusOf, addRule, proposalOf } = proposalsSetup();
    addRule({ level: 'sure' });
    addRule({ name: 'Ignore it', action: 'ignore' });
    const ignore = proposalOf('Groceries')?.matches.find((match) => match.action === 'ignore');

    expect(services.proposals.approve(tx('Groceries'))).toEqual({
      ok: false,
      issues: [{ message: 'Choose one of the matches' }],
    });
    expect(unwrap(services.proposals.approve(tx('Groceries'), ignore?.key))).toEqual({ status: 'ignored' });
    expect(statusOf(tx('Groceries'))).toBe('ignored');
    expect(services.expenses.list({}).total).toBe(0);
  });

  it('Approve of a Choice takes the match of the key sent, and fails with Choose one of the matches without one', () => {
    const { services, food, tx, statusOf, addRule, proposalOf } = proposalsSetup();
    addRule({
      results: [{ action: 'ignore' }, { action: 'create', table: 'expenses', category_id: food.id }],
    });
    const [, expense] = proposalOf('Groceries')?.matches ?? [];
    const choose = { ok: false, issues: [{ message: 'Choose one of the matches' }] };

    expect(services.proposals.approve(tx('Groceries'))).toEqual(choose);
    expect(services.proposals.approve(tx('Groceries'), 'no such key')).toEqual(choose);
    expect(unwrap(services.proposals.approve(tx('Groceries'), expense.key))).toEqual({ status: 'approved' });
    expect(statusOf(tx('Groceries'))).toBe('approved');
    expect(services.expenses.list({}).items).toMatchObject([{ original_amount: 45, category_id: food.id }]);
  });

  it('Approve of a transaction without a proposal fails', () => {
    const { services, food, tx, addRule, link } = proposalsSetup();
    addRule();
    link('Groceries', 'expenses', { original_amount: 45, category_id: food.id });
    const noProposal = { ok: false, issues: [{ message: 'The transaction has no proposal' }] };

    expect(services.proposals.approve(tx('Purchase'))).toEqual(noProposal);
    expect(services.proposals.approve(tx('Groceries'))).toEqual(noProposal);
  });
});

describe('ProposalService.batchApprove', () => {
  it('batchApprove approves the Sure proposals and ignores the Sure Ignore ones, and answers the counts', () => {
    const { services, tx, statusOf, addRule } = proposalsSetup();
    addRule({ conditions: [{ field: 'amount', operator: 'less than', values: [0] }], level: 'sure' });
    addRule({
      name: 'Zero',
      conditions: [{ field: 'amount', operator: 'equals', values: [0] }],
      action: 'ignore',
      level: 'sure',
    });

    const ids = ['Groceries', 'Purchase', 'Card check'].map(tx);
    expect(unwrap(services.proposals.batchApprove(ids))).toEqual({ approved: 2, ignored: 1, left: 0, failed: 0 });

    expect(ids.map(statusOf)).toEqual(['approved', 'approved', 'ignored']);
    expect(services.expenses.list({}).total).toBe(2);
  });

  it('batchApprove leaves Suggestions, Conflicts, and transactions without a proposal, and counts them as left', () => {
    const { services, tx, statusOf, addRule } = proposalsSetup();
    addRule({ conditions: only('Groceries') });
    addRule({ name: 'Out', conditions: [{ field: 'amount', operator: 'less than', values: [-100] }], level: 'sure' });
    addRule({ name: 'Ignore big', conditions: only('Purchase'), action: 'ignore', level: 'sure' });

    const ids = ['Groceries', 'Purchase', 'Salary', 'To savings'].map(tx);
    expect(unwrap(services.proposals.batchApprove(ids))).toEqual({ approved: 1, ignored: 0, left: 3, failed: 0 });

    expect(ids.map(statusOf)).toEqual(['pending', 'pending', 'pending', 'approved']);
  });

  it('batchApprove leaves a Choice and counts it as left', () => {
    const { services, food, tx, statusOf, addRule } = proposalsSetup();
    addRule({
      level: 'sure',
      results: [{ action: 'ignore' }, { action: 'create', table: 'expenses', category_id: food.id }],
    });

    expect(unwrap(services.proposals.batchApprove([tx('Groceries')]))).toEqual({
      approved: 0,
      ignored: 0,
      left: 1,
      failed: 0,
    });
    expect(statusOf(tx('Groceries'))).toBe('pending');
  });

  it('Approve and batchApprove take the result of the rules that count only', () => {
    const { services, food, tx, statusOf, addRule } = proposalsSetup();
    addRule({ name: 'Shop', action: 'ignore', level: 'sure' });
    addRule({
      name: 'Shop by amount',
      conditions: [{ field: 'amount', operator: 'less than', values: [0] }],
      action: 'ignore',
      level: 'sure',
    });
    addRule({
      name: 'Food',
      conditions: [{ field: 'amount', operator: 'equals', values: [-45] }],
      priority: 10,
    });
    addRule({
      name: 'Purchase',
      conditions: [{ field: 'description', operator: 'contains', values: ['purchase'] }],
      level: 'sure',
      priority: 10,
    });

    expect(unwrap(services.proposals.approve(tx('Groceries')))).toEqual({ status: 'approved' });
    expect(services.transactions.list({ id: [tx('Groceries')] }).items[0].records).toBe(1);
    expect(unwrap(services.proposals.batchApprove([tx('Purchase'), tx('To savings')]))).toEqual({
      approved: 1,
      ignored: 1,
      left: 0,
      failed: 0,
    });
    expect(services.expenses.list({}).items.map((expense) => expense.category_id)).toEqual([food.id, food.id]);
    expect(statusOf(tx('To savings'))).toBe('ignored');
  });

  it('batchApprove counts a transaction a table refused as failed and approves the others', () => {
    const setup = proposalsSetup();
    const { services, tx, statusOf, addRule } = setup;
    dividendOf(setup, 'MSFT');
    addRule({ name: 'Dividends', conditions: only('Dividend MSFT'), table: 'dividends', level: 'sure' });
    addRule({ conditions: only('Groceries'), level: 'sure' });

    const ids = [tx('Dividend MSFT'), tx('Groceries')];
    expect(unwrap(services.proposals.batchApprove(ids))).toEqual({ approved: 1, ignored: 0, left: 0, failed: 1 });

    expect(ids.map(statusOf)).toEqual(['pending', 'approved']);
  });
});
