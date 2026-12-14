import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { sql } from 'drizzle-orm';
import { describe, expect, it } from 'vitest';
import { memoryDb, openDb } from '@db';
import { newBalanceServices } from '../balances/helpers';
import { HEADER, importInto, row } from '../transactions/helpers';
import { builtInSetup, proposalsSetup, unwrap } from './helpers';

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

    expect(unwrap(services.proposals.approve(tx('Groceries')))).toMatchObject({ status: 'approved', approved: 1 });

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
      expect(unwrap(services.proposals.approve(tx(description)))).toMatchObject({ status: 'approved', approved: 1 });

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

    expect(unwrap(services.proposals.approve(tx('Dividend AAPL')))).toMatchObject({ status: 'approved', approved: 1 });

    expect(services.dividends.list({}).items).toMatchObject([
      { original_amount: 25, stock: 'AAPL', broker_id: ibkr.id, transaction_id: tx('Dividend AAPL') },
    ]);
  });

  it('Approve of a dividend rule adds the stock the list does not have', () => {
    const setup = proposalsSetup();
    const { services, tx, addRule } = setup;
    dividendOf(setup, 'MSFT');
    addRule({ conditions: only('Dividend MSFT'), table: 'dividends' });

    expect(unwrap(services.proposals.approve(tx('Dividend MSFT')))).toMatchObject({ status: 'approved', approved: 1 });

    expect(services.stocks.list({}).items.map((stock) => stock.ticker)).toEqual(['MSFT']);
    expect(services.dividends.list({}).items).toMatchObject([{ original_amount: 25, stock: 'MSFT' }]);
  });

  it('Approve of a dividend rule of a transaction without an asset answers Stock is required and makes nothing', () => {
    const { services, tx, statusOf, addRule } = proposalsSetup();
    addRule({ conditions: only('Dividend'), table: 'dividends' });

    expect(services.proposals.approve(tx('Dividend'))).toMatchObject({
      ok: false,
      issues: [{ message: 'Stock is required' }],
    });
    expect(services.dividends.list({}).total).toBe(0);
    expect(services.stocks.list({}).total).toBe(0);
    expect(statusOf(tx('Dividend'))).toBe('pending');
  });

  it('Approve of Ignore ignores the transaction', () => {
    const { services, tx, statusOf, addRule } = proposalsSetup();
    addRule({ conditions: only('Card check'), action: 'ignore' });

    expect(unwrap(services.proposals.approve(tx('Card check')))).toMatchObject({ status: 'ignored', approved: 0 });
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
    expect(unwrap(services.proposals.approve(tx('Groceries'), ignore?.key))).toMatchObject({
      status: 'ignored',
      approved: 0,
    });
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
    expect(unwrap(services.proposals.approve(tx('Groceries'), expense.key))).toMatchObject({
      status: 'approved',
      approved: 1,
    });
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
  it('Approve and Batch Approve answer the approval they made, and none when nothing was approved or ignored', () => {
    const { services, tx, addRule } = proposalsSetup();
    addRule({ conditions: only('Groceries'), level: 'sure' });
    addRule({ name: 'Check', conditions: only('Card check'), action: 'ignore', level: 'sure' });

    const one = unwrap(services.proposals.approve(tx('Groceries'))).approval_id;
    const batch = unwrap(services.proposals.batchApprove([tx('Card check'), tx('Salary')])).approval_id;

    expect(services.approvals.of(tx('Groceries'))?.approval_id).toBe(one);
    expect(services.approvals.of(tx('Card check'))?.approval_id).toBe(batch);
    expect(batch).not.toBe(one);
    expect(unwrap(services.proposals.batchApprove([tx('Salary')])).approval_id).toBeNull();
  });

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
    expect(unwrap(services.proposals.batchApprove(ids))).toMatchObject({ approved: 2, ignored: 1, left: 0, failed: 0 });

    expect(ids.map(statusOf)).toEqual(['approved', 'approved', 'ignored']);
    expect(services.expenses.list({}).total).toBe(2);
  });

  it('batchApprove leaves Suggestions, Conflicts, and transactions without a proposal, and counts them as left', () => {
    const { services, tx, statusOf, addRule } = proposalsSetup();
    addRule({ conditions: only('Groceries') });
    addRule({ name: 'Out', conditions: [{ field: 'amount', operator: 'less than', values: [-100] }], level: 'sure' });
    addRule({ name: 'Ignore big', conditions: only('Purchase'), action: 'ignore', level: 'sure' });

    const ids = ['Groceries', 'Purchase', 'Salary', 'To savings'].map(tx);
    expect(unwrap(services.proposals.batchApprove(ids))).toMatchObject({ approved: 1, ignored: 0, left: 3, failed: 0 });

    expect(ids.map(statusOf)).toEqual(['pending', 'pending', 'pending', 'approved']);
  });

  it('batchApprove leaves a Choice and counts it as left', () => {
    const { services, food, tx, statusOf, addRule } = proposalsSetup();
    addRule({
      level: 'sure',
      results: [{ action: 'ignore' }, { action: 'create', table: 'expenses', category_id: food.id }],
    });

    expect(unwrap(services.proposals.batchApprove([tx('Groceries')]))).toMatchObject({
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

    expect(unwrap(services.proposals.approve(tx('Groceries')))).toMatchObject({ status: 'approved', approved: 1 });
    expect(services.transactions.list({ id: [tx('Groceries')] }).items[0].records).toBe(1);
    expect(unwrap(services.proposals.batchApprove([tx('Purchase'), tx('To savings')]))).toMatchObject({
      approved: 1,
      ignored: 1,
      left: 0,
      failed: 0,
    });
    expect(services.expenses.list({}).items.map((expense) => expense.category_id)).toEqual([food.id, food.id]);
    expect(statusOf(tx('To savings'))).toBe('ignored');
  });

  it('batchApprove counts a transaction a table refused as failed and approves the others', () => {
    const { services, tx, statusOf, addRule } = proposalsSetup();
    addRule({ name: 'Dividends', conditions: only('Dividend'), table: 'dividends', level: 'sure' });
    addRule({ conditions: only('Groceries'), level: 'sure' });

    const ids = [tx('Dividend'), tx('Groceries')];
    expect(unwrap(services.proposals.batchApprove(ids))).toMatchObject({ approved: 1, ignored: 0, left: 0, failed: 1 });

    expect(ids.map(statusOf)).toEqual(['pending', 'approved']);
  });

  it('Approve of Transfer makes the outgoing side for money out and the incoming side for money in, of the type of the result, and the transaction is Approved', () => {
    const { services, black, tx, statusOf, addRule } = proposalsSetup();
    addRule({ name: 'Savings', conditions: only('To savings'), table: 'transfers', transfer_type: 'transfer' });
    addRule({ name: 'Cash in', conditions: only('Salary'), table: 'transfers', transfer_type: 'atm' });

    expect(unwrap(services.proposals.approve(tx('To savings')))).toMatchObject({ status: 'approved', approved: 1 });
    expect(unwrap(services.proposals.approve(tx('Salary')))).toMatchObject({ status: 'approved', approved: 1 });

    const transfers = services.transfers.list({ size: 10, sortBy: 'id', sortOrder: 'asc' }).items;
    expect(transfers).toMatchObject([
      { type: 'transfer', from_account_id: black.id, sent_amount: 300, to_account_id: null },
      { type: 'atm', to_account_id: black.id, received_amount: 800, from_account_id: null },
    ]);
    expect([statusOf(tx('To savings')), statusOf(tx('Salary'))]).toEqual(['approved', 'approved']);
  });
});

type BuiltIn = ReturnType<typeof builtInSetup>;

/** `-500.00 EUR Out` of Black on 3 Mar, and `+500.00 EUR In` of Card of Privat on 4 Mar. */
function transferOf(setup: BuiltIn) {
  setup.file(setup.mono, [{ bank_description: 'Out', original_amount: -500 }]);
  setup.file(setup.privat, [
    { bank_description: 'In', original_amount: 500, date: '2026-03-04', account_number: '11112222' },
  ]);
}

/** A trade `-1000.00 USD Trade` on 7 Mar of Trading of XTB with the commission `2.00`, and `-2.00 USD Fee`. */
function tradeAndFee(setup: BuiltIn) {
  setup.file(setup.xtb, [
    {
      bank_description: 'Trade',
      original_amount: -1000,
      bank_commission_amount: 2,
      original_currency: 'USD',
      date: '2026-03-07',
      account_number: '33334444',
    },
    {
      bank_description: 'Fee',
      original_amount: -2,
      original_currency: 'USD',
      date: '2026-03-07',
      account_number: '33334444',
    },
  ]);
}

/** Makes a record of a table of the whole amount of a transaction with these values. */
function recordOf(
  { services }: BuiltIn,
  id: number,
  table: Parameters<BuiltIn['services']['transactionLinks']['create']>[1],
  values = {},
) {
  const defaults = unwrap(services.transactionLinks.defaults(id, table));
  return unwrap(services.transactionLinks.create(id, table, { ...defaults, ...values }));
}

/** A rule of the user of the transactions of a description: by default Expense of Groceries, Sure. */
function ruleFor(setup: BuiltIn, description: string, values: Record<string, unknown> = {}) {
  return unwrap(
    setup.services.rules.create({
      name: `Rule ${description}`,
      conditions: [{ field: 'description', operator: 'is', values: [description] }],
      results: [{ action: 'create', table: 'expenses', category_id: setup.groceries.id }],
      level: 'sure',
      ...values,
    }),
  );
}

/** A purchase `-45.00 UAH SILPO` on 2 Mar approved as an expense, and its two refunds of `45.00` on 10 and 11 Mar. */
function twoRefunds(setup: BuiltIn) {
  setup.file(setup.privat, [
    {
      bank_description: 'SILPO',
      original_amount: -45,
      original_currency: 'UAH',
      date: '2026-03-02',
      account_number: '11112222',
    },
    {
      bank_description: 'SILPO later',
      original_amount: 45,
      original_currency: 'UAH',
      date: '2026-03-11',
      account_number: '11112222',
    },
    {
      bank_description: 'SILPO earlier',
      original_amount: 45,
      original_currency: 'UAH',
      date: '2026-03-10',
      account_number: '11112222',
    },
  ]);
  recordOf(setup, setup.tx('SILPO'), 'expenses', { category_id: setup.groceries.id });
}

/** The statuses of transactions by their descriptions. */
const statuses = ({ services, tx }: BuiltIn, ...descriptions: string[]) =>
  descriptions.map((description) => [
    description,
    services.transactions.list({ id: [tx(description)] }).items[0].status,
  ]);

/** How many transfers, expenses, commissions, and taxes are stored. */
const stored = ({ services }: BuiltIn) => [
  services.transfers.list({ size: 100 }).total,
  services.expenses.list({ size: 100 }).total,
  services.commissions.list({ size: 100 }).total,
  services.taxes.list({ size: 100 }).total,
];

describe('ProposalService.approve: matches with a target', () => {
  it('Approve of a transfer proposal approves both transactions, and the other one has no proposal after it', () => {
    const setup = builtInSetup();
    transferOf(setup);

    expect(unwrap(setup.services.proposals.approve(setup.tx('Out')))).toMatchObject({
      status: 'approved',
      approved: 2,
    });

    expect(statuses(setup, 'Out', 'In')).toEqual([
      ['Out', 'approved'],
      ['In', 'approved'],
    ]);
    expect(setup.proposalOf('In')).toBeNull();
    expect(stored(setup)).toEqual([1, 0, 0, 0]);
  });

  it('Approve of the one match with the key of another fails with Choose one of the matches, and nothing is written', () => {
    const setup = builtInSetup();
    transferOf(setup);
    const [match] = setup.proposalOf('Out')?.matches ?? [];
    const other = match.key.replace(/\d+$/, String(setup.tx('Out')));

    expect(setup.services.proposals.approve(setup.tx('Out'), other)).toEqual({
      ok: false,
      issues: [{ message: 'Choose one of the matches' }],
    });
    expect(stored(setup)).toEqual([0, 0, 0, 0]);
    expect(unwrap(setup.services.proposals.approve(setup.tx('Out'), match.key))).toMatchObject({
      status: 'approved',
      approved: 2,
    });
  });

  it('Approve of 2 options without a key fails with Choose one of the matches, and with a key takes that target', () => {
    const setup = builtInSetup();
    transferOf(setup);
    setup.file(setup.mono, [{ bank_description: 'Main in', original_amount: 500, account_number: '26205678' }]);
    const [, second] = setup.proposalOf('Out')?.matches ?? [];

    expect(setup.services.proposals.approve(setup.tx('Out'))).toEqual({
      ok: false,
      issues: [{ message: 'Choose one of the matches' }],
    });
    expect(unwrap(setup.services.proposals.approve(setup.tx('Out'), second.key))).toMatchObject({
      status: 'approved',
      approved: 2,
    });
    expect(statuses(setup, 'Out', 'In', 'Main in')).toEqual([
      ['Out', 'approved'],
      ['In', 'pending'],
      ['Main in', 'approved'],
    ]);
  });

  it('Approve of a refund, of a commission, and of a tax proposal with an approved target makes the linked record', () => {
    const setup = builtInSetup();
    const { services, tx, groceries, salary } = setup;
    setup.file(setup.privat, [
      {
        bank_description: 'SILPO',
        original_amount: -45,
        original_currency: 'UAH',
        date: '2026-03-02',
        account_number: '11112222',
      },
      {
        bank_description: 'SILPO back',
        original_amount: 45,
        original_currency: 'UAH',
        date: '2026-03-10',
        account_number: '11112222',
      },
    ]);
    setup.file(setup.xtb, [
      {
        bank_description: 'Income',
        original_amount: 1000,
        bank_commission_amount: 2,
        original_currency: 'USD',
        date: '2026-03-08',
        bank_asset: 'AAPL',
        account_number: '33334444',
      },
      {
        bank_description: 'Fee',
        original_amount: -2,
        original_currency: 'USD',
        date: '2026-03-08',
        account_number: '33334444',
      },
      {
        bank_description: 'Tax',
        original_amount: -1.5,
        original_currency: 'USD',
        date: '2026-03-08',
        bank_asset: 'AAPL',
        account_number: '33334444',
      },
    ]);
    const expense = recordOf(setup, tx('SILPO'), 'expenses', { category_id: groceries.id });
    const income = recordOf(setup, tx('Income'), 'incomes', { category_id: salary.id });

    for (const description of ['SILPO back', 'Fee', 'Tax'])
      expect(unwrap(services.proposals.approve(tx(description)))).toMatchObject({ status: 'approved', approved: 1 });

    expect(services.expenses.list({ size: 10 }).items.find((row) => row.original_amount < 0)).toMatchObject({
      refund_of_id: expense.id,
    });
    expect(services.commissions.list({ size: 10 }).items).toMatchObject([{ income_id: income.id, withheld: true }]);
    expect(services.taxes.list({ size: 10 }).items).toMatchObject([{ income_id: income.id, withheld: true }]);
  });

  it('Approve of a commission and of a tax of a rule of the user that took the target writes the type and the base of the result, withholding, linked to the record of the target', () => {
    const setup = builtInSetup();
    const { services, tx, salary } = setup;
    setup.file(setup.xtb, [
      {
        bank_description: 'Income',
        original_amount: 1000,
        bank_commission_amount: 2,
        original_currency: 'USD',
        date: '2026-03-08',
        bank_asset: 'AAPL',
        account_number: '33334444',
      },
      {
        bank_description: 'Fee',
        original_amount: -2,
        original_currency: 'USD',
        date: '2026-03-08',
        account_number: '33334444',
      },
      {
        bank_description: 'Tax',
        original_amount: -1.5,
        original_currency: 'USD',
        date: '2026-03-08',
        bank_asset: 'AAPL',
        account_number: '33334444',
      },
    ]);
    const income = recordOf(setup, tx('Income'), 'incomes', { category_id: salary.id });
    ruleFor(setup, 'Fee', { results: [{ action: 'create', table: 'commissions', commission_type: 'broker' }] });
    ruleFor(setup, 'Tax', { results: [{ action: 'create', table: 'taxes', tax_type: 'tax', tax_base: 'incomes' }] });

    unwrap(services.proposals.approve(tx('Fee')));
    unwrap(services.proposals.approve(tx('Tax')));

    expect(services.commissions.list({ size: 10 }).items).toMatchObject([
      { type: 'broker', withheld: true, income_id: income.id },
    ]);
    expect(services.taxes.list({ size: 10 }).items).toMatchObject([
      { type: 'tax', base: 'incomes', withheld: true, income_id: income.id },
    ]);
  });

  it('Approve of a match whose target is pending with a Sure proposal approves the target first and then links to its record', () => {
    const setup = builtInSetup();
    const { services, tx } = setup;
    setup.file(setup.privat, [
      {
        bank_description: 'SILPO',
        original_amount: -45,
        original_currency: 'UAH',
        date: '2026-03-02',
        account_number: '11112222',
      },
      {
        bank_description: 'SILPO back',
        original_amount: 45,
        original_currency: 'UAH',
        date: '2026-03-10',
        account_number: '11112222',
      },
    ]);
    ruleFor(setup, 'SILPO');

    expect(unwrap(services.proposals.approve(tx('SILPO back')))).toMatchObject({ status: 'approved', approved: 2 });

    const [expense, refund] = services.expenses.list({ size: 10, sortBy: 'id', sortOrder: 'asc' }).items;
    expect([expense.transaction_id, expense.original_amount]).toEqual([tx('SILPO'), 45]);
    expect(refund).toMatchObject({ transaction_id: tx('SILPO back'), original_amount: -45, refund_of_id: expense.id });
  });

  it('Approve of a match whose target is pending without a Sure proposal fails with Approve the operation first, and nothing is written', () => {
    const setup = builtInSetup();
    tradeAndFee(setup);

    expect(setup.services.proposals.approve(setup.tx('Fee'))).toEqual({
      ok: false,
      issues: [{ message: 'Approve the operation first' }],
    });
    expect(stored(setup)).toEqual([0, 0, 0, 0]);
  });

  it('a target that fails its own approval fails the call, and nothing is written', () => {
    const setup = builtInSetup();
    tradeAndFee(setup);
    ruleFor(setup, 'Trade', { results: [{ action: 'create', table: 'dividends' }] });

    expect(setup.services.proposals.approve(setup.tx('Fee'))).toMatchObject({ ok: false });
    expect(stored(setup)).toEqual([0, 0, 0, 0]);
    expect(statuses(setup, 'Trade', 'Fee')).toEqual([
      ['Trade', 'pending'],
      ['Fee', 'pending'],
    ]);
  });

  it('Approve of a fee of a pending side of a transfer approves both sides and links the fee', () => {
    const setup = builtInSetup();
    tradeAndFee(setup);
    setup.file(setup.mono, [
      {
        bank_description: 'Deposit',
        original_amount: 1000,
        original_currency: 'USD',
        date: '2026-03-07',
        account_number: '26205678',
      },
    ]);

    expect(unwrap(setup.services.proposals.approve(setup.tx('Fee')))).toMatchObject({
      status: 'approved',
      approved: 3,
    });

    expect(statuses(setup, 'Trade', 'Fee', 'Deposit').map(([, status]) => status)).toEqual([
      'approved',
      'approved',
      'approved',
    ]);
    const [transfer] = setup.services.transfers.list({ size: 10 }).items;
    expect(setup.services.commissions.list({ size: 10 }).items).toMatchObject([{ transfer_id: transfer.id }]);
  });

  it('approve answers how many transactions left Pending: 1, 2 with the other side or the target, 3 for a fee of a pending side of a transfer', () => {
    const setup = builtInSetup();
    ruleFor(setup, 'Coffee');
    setup.file(setup.mono, [{ bank_description: 'Coffee', original_amount: -3 }]);
    transferOf(setup);

    expect(unwrap(setup.services.proposals.approve(setup.tx('Coffee')))).toMatchObject({
      status: 'approved',
      approved: 1,
    });
    expect(unwrap(setup.services.proposals.approve(setup.tx('In')))).toMatchObject({ status: 'approved', approved: 2 });
    tradeAndFee(setup);
    setup.file(setup.mono, [
      {
        bank_description: 'Deposit',
        original_amount: 1000,
        original_currency: 'USD',
        date: '2026-03-07',
        account_number: '26205678',
      },
    ]);
    expect(unwrap(setup.services.proposals.approve(setup.tx('Fee')))).toMatchObject({
      status: 'approved',
      approved: 3,
    });
  });
});

describe('ProposalService.batchApprove: matches with a target', () => {
  it('batchApprove approves the Sure matches with a target and leaves the Suggestions', () => {
    const setup = builtInSetup();
    transferOf(setup);
    setup.file(setup.mono, [{ bank_description: 'Close out', original_amount: -300, date: '2026-03-10' }]);
    setup.file(setup.privat, [
      { bank_description: 'Close in', original_amount: 297, date: '2026-03-18', account_number: '11112222' },
    ]);

    expect(unwrap(setup.services.proposals.batchApprove([setup.tx('Out'), setup.tx('Close out')]))).toMatchObject({
      approved: 2,
      ignored: 0,
      left: 1,
      failed: 0,
    });
    expect(statuses(setup, 'Out', 'In', 'Close out').map(([, status]) => status)).toEqual([
      'approved',
      'approved',
      'pending',
    ]);
  });

  it('batchApprove of a fee selected before its operation approves both, whatever the order of the selection', () => {
    const setup = builtInSetup();
    tradeAndFee(setup);
    ruleFor(setup, 'Trade', { results: [{ action: 'create', table: 'transfers', transfer_type: 'transfer' }] });

    expect(unwrap(setup.services.proposals.batchApprove([setup.tx('Fee'), setup.tx('Trade')]))).toMatchObject({
      approved: 2,
      ignored: 0,
      left: 0,
      failed: 0,
    });
    expect(statuses(setup, 'Trade', 'Fee').map(([, status]) => status)).toEqual(['approved', 'approved']);
    expect(stored(setup)).toEqual([1, 0, 1, 0]);
  });

  it('batchApprove takes the transactions by the date, the bank time, and the id: of two refunds of the whole of one purchase the earlier is linked and the later is left, whatever the order of the selection', () => {
    const setup = builtInSetup();
    const { services, tx } = setup;
    twoRefunds(setup);

    expect(unwrap(services.proposals.batchApprove([tx('SILPO later'), tx('SILPO earlier')]))).toMatchObject({
      approved: 1,
      ignored: 0,
      left: 1,
      failed: 0,
    });
    expect(statuses(setup, 'SILPO later', 'SILPO earlier')).toEqual([
      ['SILPO later', 'pending'],
      ['SILPO earlier', 'approved'],
    ]);
  });

  it('batchApprove on a newly opened database leaves a fee whose operation is not Sure, and a write after it keeps the proposals', () => {
    const memory = memoryDb();
    const setup = builtInSetup(memory);
    ruleFor(setup, 'Coffee');
    setup.file(setup.mono, [{ bank_description: 'Coffee', original_amount: -3 }]);
    tradeAndFee(setup);
    const ids = [setup.tx('Coffee'), setup.tx('Fee')];
    const folder = mkdtempSync(path.join(tmpdir(), 'gc-options-'));
    const file = path.join(folder, 'data.db');
    memory.run(sql.raw(`vacuum into '${file}'`));
    const db = openDb(file);
    try {
      const opened = newBalanceServices(db);

      // The part of the fee is undone after the options of the coffee are worked out inside it.
      expect(unwrap(opened.proposals.batchApprove(ids))).toMatchObject({ approved: 1, ignored: 0, left: 1, failed: 0 });
      const [expense] = opened.expenses.list({ size: 10 }).items;
      unwrap(opened.expenses.delete(expense.id));

      expect(unwrap(opened.proposals.of(ids[0]))?.level).toBe('sure');
    } finally {
      db.close();
      rmSync(folder, { recursive: true, force: true });
    }
  });

  it('batchApprove leaves two payments that contest one received transaction, and their fees', () => {
    const setup = builtInSetup();
    setup.file(setup.xtb, [
      {
        bank_description: 'From XTB',
        original_amount: -200,
        original_currency: 'USD',
        bank_commission_amount: 1,
        date: '2026-03-07',
        account_number: '33334444',
      },
      {
        bank_description: 'XTB fee',
        original_amount: -1,
        original_currency: 'USD',
        date: '2026-03-07',
        account_number: '33334444',
      },
    ]);
    setup.file(setup.mono, [
      {
        bank_description: 'From Main',
        original_amount: -200,
        original_currency: 'USD',
        date: '2026-03-07',
        account_number: '26205678',
      },
    ]);
    setup.file(setup.privat, [
      {
        bank_description: 'Received',
        original_amount: 200,
        original_currency: 'USD',
        date: '2026-03-07',
        account_number: '11112222',
      },
    ]);
    const ids = ['From XTB', 'XTB fee', 'From Main', 'Received'].map(setup.tx);

    expect(unwrap(setup.services.proposals.batchApprove(ids))).toMatchObject({
      approved: 0,
      ignored: 0,
      left: 4,
      failed: 0,
    });
  });

  it('batchApprove of both sides of one transfer counts them as approved once each and makes one transfer', () => {
    const setup = builtInSetup();
    transferOf(setup);

    expect(unwrap(setup.services.proposals.batchApprove([setup.tx('In'), setup.tx('Out')]))).toMatchObject({
      approved: 2,
      ignored: 0,
      left: 0,
      failed: 0,
    });
    expect(stored(setup)).toEqual([1, 0, 0, 0]);
  });

  it('batchApprove of a fee whose Sure target is outside the selection approves the target with it and counts both as approved', () => {
    const setup = builtInSetup();
    tradeAndFee(setup);
    ruleFor(setup, 'Trade', { results: [{ action: 'create', table: 'transfers', transfer_type: 'transfer' }] });

    expect(unwrap(setup.services.proposals.batchApprove([setup.tx('Fee')]))).toMatchObject({
      approved: 2,
      ignored: 0,
      left: 0,
      failed: 0,
    });
  });

  it('batchApprove counts a match whose target was taken earlier in the selection, or cannot be approved, as left', () => {
    const setup = builtInSetup();
    twoRefunds(setup);
    tradeAndFee(setup);

    expect(
      unwrap(setup.services.proposals.batchApprove(['SILPO earlier', 'SILPO later', 'Fee'].map(setup.tx))),
    ).toMatchObject({
      approved: 1,
      ignored: 0,
      left: 2,
      failed: 0,
    });
  });
});

describe('ProposalService.batchApprove with a key', () => {
  /** The key of the match of this label of a transaction. */
  const keyOf = ({ proposalOf }: Pick<Setup, 'proposalOf'>, description: string, label: string) => {
    const match = proposalOf(description)?.matches.find((each) => each.label === label);
    if (!match) throw new Error(`No match ${label} of ${description}`);
    return match.key;
  };

  it('batchApprove with a key approves that match of a Choice, of a Conflict, of a Suggestion, and of a Sure proposal, and answers one approval', () => {
    const setup = proposalsSetup();
    const { services, food, tx, statusOf, addRule, proposalOf } = setup;
    const expense = { action: 'create' as const, table: 'expenses' as const, category_id: food.id };
    addRule({ name: 'Choice', conditions: only('To savings'), results: [{ action: 'ignore' }, expense] });
    addRule({ name: 'Conflict', conditions: only('Money back') });
    addRule({ name: 'Ignore it', conditions: only('Money back'), action: 'ignore' });
    addRule({ name: 'Suggestion', conditions: only('Purchase') });
    addRule({ name: 'Sure', conditions: only('Groceries'), level: 'sure' });
    const descriptions = ['To savings', 'Money back', 'Purchase', 'Groceries'];
    expect(descriptions.map((each) => proposalOf(each)?.level)).toEqual(['choice', 'conflict', 'suggestion', 'sure']);
    const ids = descriptions.map(tx);

    const done = unwrap(services.proposals.batchApprove(ids, keyOf(setup, 'Groceries', 'Expense · Food')));

    expect(done).toEqual({
      approved: 4,
      ignored: 0,
      left: 0,
      failed: 0,
      approval_id: expect.any(Number) as number,
    });
    expect(ids.map(statusOf)).toEqual(['approved', 'approved', 'approved', 'approved']);
    expect(services.expenses.list({}).items.map((each) => each.category_id)).toEqual(ids.map(() => food.id));
    expect(services.transactions.list({ approval_id: [done.approval_id as number] }).total).toBe(4);
  });

  it('batchApprove with a key leaves a transaction without the match, and counts it as left', () => {
    const setup = proposalsSetup();
    const { services, tx, statusOf, addRule } = setup;
    addRule({ conditions: only('Groceries') });
    addRule({ name: 'Other', conditions: only('Purchase'), action: 'ignore', level: 'sure' });
    const ids = ['Groceries', 'Purchase', 'Salary'].map(tx);

    expect(unwrap(services.proposals.batchApprove(ids, keyOf(setup, 'Groceries', 'Expense · Food')))).toMatchObject({
      approved: 1,
      ignored: 0,
      left: 2,
      failed: 0,
    });
    expect(ids.map(statusOf)).toEqual(['approved', 'pending', 'pending']);
  });

  it('batchApprove with the key of Ignore ignores the transactions, and counts them as ignored', () => {
    const setup = proposalsSetup();
    const { services, food, tx, statusOf, addRule } = setup;
    addRule({
      conditions: only('Groceries'),
      results: [{ action: 'create', table: 'expenses', category_id: food.id }, { action: 'ignore' }],
    });
    addRule({ name: 'Check', conditions: only('Card check'), action: 'ignore' });
    const ids = ['Groceries', 'Card check'].map(tx);

    expect(unwrap(services.proposals.batchApprove(ids, keyOf(setup, 'Card check', 'Ignore')))).toMatchObject({
      approved: 0,
      ignored: 2,
      left: 0,
      failed: 0,
    });
    expect(ids.map(statusOf)).toEqual(['ignored', 'ignored']);
    expect(services.expenses.list({}).total).toBe(0);
  });

  it('batchApprove with a key counts a transaction a table refused as failed and approves the others', () => {
    const setup = proposalsSetup();
    const { services, tx, statusOf, addRule } = setup;
    unwrap(services.stocks.create({ ticker: 'AAPL', currency: 'USD' }));
    dividendOf(setup);
    addRule({
      conditions: [{ field: 'description', operator: 'contains', values: ['Dividend'] }],
      table: 'dividends',
    });
    const ids = ['Dividend', 'Dividend AAPL'].map(tx);

    expect(unwrap(services.proposals.batchApprove(ids, keyOf(setup, 'Dividend', 'Dividend')))).toMatchObject({
      approved: 1,
      ignored: 0,
      left: 0,
      failed: 1,
    });
    expect(ids.map(statusOf)).toEqual(['pending', 'approved']);
  });

  it('batchApprove with the key of a match with a target approves nothing, and counts every transaction as left', () => {
    const setup = builtInSetup();
    transferOf(setup);
    const ids = ['Out', 'In'].map(setup.tx);

    expect(unwrap(setup.services.proposals.batchApprove(ids, keyOf(setup, 'Out', 'Transfer to Privat Card')))).toEqual({
      approved: 0,
      ignored: 0,
      left: 2,
      failed: 0,
      approval_id: null,
    });
    expect(stored(setup)).toEqual([0, 0, 0, 0]);
  });
});
