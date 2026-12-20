import { describe, expect, it } from 'vitest';
import { MARCH, reviewsSetup } from '../approvals/helpers';
import { linksSetup, unwrap } from './helpers';
import { HEADER, importInto, row } from '../transactions/helpers';

describe('TransactionLinkService.create', () => {
  it('an expense made from a transaction takes its date, currency, and account, and the transaction is approved', () => {
    const { services, food, black, tx, statusOf, link } = linksSetup();

    const { id } = link('Groceries', 'expenses', { original_amount: 45, category_id: food.id });

    expect(services.expenses.get(id)).toMatchObject({
      date: '2026-03-10',
      original_amount: 45,
      original_currency: 'EUR',
      account_id: black.id,
      transaction_id: tx('Groceries'),
    });
    expect(statusOf(tx('Groceries'))).toBe('approved');
  });

  it('an expense made of a transaction dated tomorrow is created with that date', () => {
    const { services, mono, black, food } = linksSetup();
    importInto(services, mono.id, black.id, [HEADER, row({ date: '2026-03-16', bank_description: 'Ahead' })]);
    const id = services.transactions.list({ size: 100 }).items.find((t) => t.bank_description === 'Ahead')!.id;

    const { id: expense } = unwrap(
      services.transactionLinks.create(id, 'expenses', { original_amount: 10, category_id: food.id }),
    );

    expect(services.expenses.get(expense)).toMatchObject({ date: '2026-03-16', transaction_id: id });
  });

  it('defaults give the date, currency, account, and the amount that is left, in the sign of the table', () => {
    const { services, black, ibkr, gold, tx } = linksSetup();
    const defaults = (description: string, table: Parameters<typeof services.transactionLinks.defaults>[1]) =>
      unwrap(services.transactionLinks.defaults(tx(description), table));
    const own = { date: '2026-03-10', original_currency: 'EUR', account_id: black.id };

    expect(defaults('Groceries', 'expenses')).toEqual({ ...own, original_amount: 45 });
    expect(defaults('Groceries', 'incomes')).toEqual({ ...own, original_amount: -45 });
    expect(defaults('Salary', 'taxes')).toEqual({ ...own, original_amount: -800 });
    expect(defaults('Salary', 'commissions')).toEqual({ ...own, original_amount: -800 });
    expect(defaults('Dividend', 'dividends')).toEqual({
      date: '2026-03-10',
      original_currency: 'USD',
      account_id: gold.id,
      broker_id: ibkr.id,
      original_amount: 30,
    });
    expect(defaults('Groceries', 'transfers')).toEqual({
      from_account_id: black.id,
      sent_date: '2026-03-10',
      sent_currency: 'EUR',
      sent_amount: 45,
    });
  });

  it('a second record starts at what the first left: an income of 1000 on +800 leaves a tax of 200', () => {
    const { services, salary, tx, statusOf, link } = linksSetup();

    link('Salary', 'incomes', { original_amount: 1000, category_id: salary.id });

    expect(unwrap(services.transactionLinks.defaults(tx('Salary'), 'taxes')).original_amount).toBe(200);
    expect(statusOf(tx('Salary'))).toBe('pending');
    link('Salary', 'taxes', { original_amount: 200, withheld: true });
    expect(statusOf(tx('Salary'))).toBe('approved');
  });

  it('money in gives an expense a negative amount, a refund', () => {
    const { services, food, tx, statusOf, link } = linksSetup();

    const defaults = unwrap(services.transactionLinks.defaults(tx('Money back'), 'expenses'));
    expect(defaults.original_amount).toBe(-12);

    link('Money back', 'expenses', { ...defaults, category_id: food.id });
    expect(statusOf(tx('Money back'))).toBe('approved');
  });

  it('the defaults of a dividend start with the asset of the transaction as its stock', () => {
    const { services, ibkr, gold, tx } = linksSetup();
    unwrap(services.stocks.create({ ticker: 'AAPL' }));
    importInto(services, ibkr.id, gold.id, [
      [...HEADER, 'bank_asset'],
      ...[
        ['Listed', 'aapl'],
        ['New', ' MSFT '],
      ].map(([bank_description, asset]) => [...row({ bank_description, original_currency: 'USD' }), asset]),
    ]);
    const defaults = (description: string) => unwrap(services.transactionLinks.defaults(tx(description), 'dividends'));

    expect(defaults('Listed')).toMatchObject({ stock: 'AAPL', broker_id: ibkr.id });
    expect(defaults('New')).toMatchObject({ stock: 'MSFT' });
    expect(defaults('Dividend')).not.toHaveProperty('stock');
    expect(services.stocks.list({}).total).toBe(1);
  });

  it('a transfer takes the outgoing side below zero and the incoming side otherwise', () => {
    const { services, black, main, tx, statusOf, link } = linksSetup();

    const out = link('To savings', 'transfers', {
      sent_amount: 300,
      to_account_id: main.id,
      received_date: '2026-03-10',
      received_amount: 300,
      received_currency: 'EUR',
    });
    expect(services.transfers.get(out.id)).toMatchObject({
      from_account_id: black.id,
      sent_transaction_id: tx('To savings'),
      to_account_id: main.id,
      received_transaction_id: null,
    });
    expect(statusOf(tx('To savings'))).toBe('approved');

    const incoming = link('Money back', 'transfers', { received_amount: 12 });
    expect(services.transfers.get(incoming.id)).toMatchObject({
      outgoing_id: null,
      to_account_id: black.id,
      received_transaction_id: tx('Money back'),
    });
  });

  it('the date, currency, and account sent are replaced by those of the transaction; the amount sent is kept', () => {
    const { services, food, black, main, link } = linksSetup();

    const { id } = link('Purchase', 'expenses', {
      date: '2026-01-01',
      original_amount: 100,
      original_currency: 'USD',
      account_id: main.id,
      category_id: food.id,
    });

    expect(services.expenses.get(id)).toMatchObject({
      date: '2026-03-10',
      original_amount: 100,
      original_currency: 'EUR',
      account_id: black.id,
    });
  });

  it('an approved transaction and an ignored one take no record, each with its message', () => {
    const { services, food, tx, link } = linksSetup();
    link('Groceries', 'expenses', { original_amount: 45, category_id: food.id });
    unwrap(services.transactions.ignore([tx('Card check')]));

    expect(services.transactionLinks.create(tx('Groceries'), 'expenses', { category_id: food.id })).toEqual({
      ok: false,
      issues: [{ message: 'Transaction is approved' }],
    });
    expect(services.transactionLinks.create(tx('Card check'), 'expenses', { category_id: food.id })).toEqual({
      ok: false,
      issues: [{ message: 'Transaction is ignored' }],
    });
  });

  it('the issues of the table are answered as its own create answers them', () => {
    const { services, black, tx } = linksSetup();
    const values = { date: '2026-03-10', original_amount: 45, original_currency: 'EUR', account_id: black.id };

    const own = services.expenses.create(values);
    const linked = services.transactionLinks.create(tx('Groceries'), 'expenses', { original_amount: 45 });

    expect(own.ok).toBe(false);
    expect(linked).toEqual(own);
  });

  it('an External commission takes no transaction', () => {
    const { services, tx } = linksSetup();

    expect(
      services.transactionLinks.create(tx('Purchase'), 'commissions', { original_amount: 5, external: true }),
    ).toEqual({ ok: false, issues: [{ message: 'External record has no transaction' }] });
  });

  it('a transaction with an open review takes no new record, and stays a target of a refund and of a commission', () => {
    const { services, approved, save, spend, tx, groceries, shown, expenseOf } = reviewsSetup();
    approved({ bank_description: 'SILPO', original_amount: -45, date: '2026-03-02', bank_commission_amount: 2 });
    spend(
      { bank_description: 'SILPO back', original_amount: 45, date: '2026-03-12' },
      { bank_description: 'Fee', original_amount: -2, date: '2026-03-02' },
    );
    const ofTargets = () => ['SILPO back', 'Fee'].map((each) => unwrap(services.proposals.of(tx(each))));
    const before = ofTargets();

    save({ periods: [MARCH] });

    expect(shown('SILPO')[0]).toBe('pending');
    expect(
      services.transactionLinks.create(tx('SILPO'), 'expenses', { original_amount: 1, category_id: groceries.id }),
    ).toEqual({ ok: false, issues: [{ message: 'Transaction is approved' }] });
    expect(ofTargets()).toEqual(before);
    const asApprovedTheRefundGetsItsExpenseAndTheFeeNoCommissionWhichAnExpenseNeverHas = [
      { label: 'Refund of Expense · Groceries', level: 'sure' },
      { label: null, level: 'unmatched' },
    ];
    expect(before).toMatchObject(asApprovedTheRefundGetsItsExpenseAndTheFeeNoCommissionWhichAnExpenseNeverHas);
    unwrap(services.proposals.approve(tx('SILPO back')));
    expect(services.expenses.list({ refund_of_id: [expenseOf('SILPO').id] }).items).toHaveLength(1);
    expect(shown('SILPO')[0]).toBe('pending');
  });
});
