import { describe, expect, it } from 'vitest';
import { eq } from 'drizzle-orm';
import { expenses, memoryDb } from '@db';
import { linksSetup, unwrap } from '../transaction-links/helpers';
import { NOW } from '../balances/helpers';
import { MARCH, bankSetup, reviewsSetup } from '../approvals/helpers';

type Setup = ReturnType<typeof linksSetup>;

const statuses = ({ services }: Setup, options: Parameters<Setup['services']['transactions']['list']>[0] = {}) =>
  services.transactions
    .list({ currency: 'EUR', size: 100, ...options })
    .items.map((item) => [item.bank_description, item.status]);

describe('TransactionService status', () => {
  it('a transaction without records is pending', () => {
    const setup = linksSetup();
    expect(setup.statusOf(setup.tx('Groceries'))).toBe('pending');
    expect(setup.services.transactions.list({ size: 100 }).items.every((item) => item.status === 'pending')).toBe(true);
  });

  it('records that add up to the amount at two decimals make it approved, and less or more leaves it pending', () => {
    const { food, tx, statusOf, link } = linksSetup();

    link('Purchase', 'expenses', { original_amount: 60.1, category_id: food.id });
    expect(statusOf(tx('Purchase'))).toBe('pending');
    link('Purchase', 'expenses', { original_amount: 44.904, category_id: food.id });
    expect(statusOf(tx('Purchase'))).toBe('approved');

    link('Groceries', 'expenses', { original_amount: 46, category_id: food.id });
    expect(statusOf(tx('Groceries'))).toBe('pending');
  });

  it('an expense, a tax, and a commission add minus their amount; an income and a dividend their amount; a side by its direction', () => {
    const { services, food, salary, main, tx, link } = linksSetup();
    const linked = (description: string) =>
      services.transactions.list({ size: 100 }).items.find((item) => item.id === tx(description))?.linked_amount;

    link('Salary', 'incomes', { original_amount: 1000, category_id: salary.id });
    link('Salary', 'taxes', { original_amount: 150, withheld: true });
    link('Salary', 'commissions', { original_amount: 20 });
    link('Salary', 'expenses', { original_amount: 10, category_id: food.id });
    expect(linked('Salary')).toBe(820);
    link('Money back', 'transfers', { received_amount: 5 });
    expect(linked('Money back')).toBe(5);
    link('Dividend', 'dividends', { original_amount: 30, stock: 'AAPL' });
    expect(linked('Dividend')).toBe(30);
    link('To savings', 'transfers', {
      sent_amount: 300,
      to_account_id: main.id,
      received_date: '2026-03-10',
      received_amount: 300,
      received_currency: 'EUR',
    });
    expect(linked('To savings')).toBe(-300);
  });

  it('list filters by status and answers records, linked_amount, and status_at', () => {
    const setup = linksSetup();
    const { services, food, tx, link } = setup;
    link('Groceries', 'expenses', { original_amount: 45, category_id: food.id });
    link('Purchase', 'expenses', { original_amount: 100, category_id: food.id });
    unwrap(services.transactions.ignore([tx('Card check')]));

    expect(statuses(setup, { status: ['approved'] })).toEqual([['Groceries', 'approved']]);
    expect(
      services.transactions.list({ status: ['pending'], size: 100 }).items.map((item) => item.bank_description),
    ).toEqual(['Dividend', 'Salary', 'Money back', 'Purchase', 'To savings']);
    expect(statuses(setup, { status: ['ignored', 'approved'] })).toHaveLength(2);
    const purchase = services.transactions
      .list({ status: ['pending'], size: 100 })
      .items.find((item) => item.id === tx('Purchase'));
    expect(purchase).toMatchObject({ records: 1, linked_amount: -100, status: 'pending' });
    expect(purchase?.status_at).toBeTypeOf('number');
  });

  it('statusCounts counts every status within the filter', () => {
    const { services, food, gold, tx, link } = linksSetup();
    link('Groceries', 'expenses', { original_amount: 45, category_id: food.id });
    unwrap(services.transactions.ignore([tx('Card check'), tx('Dividend')]));

    expect(services.transactions.statusCounts({})).toEqual({ pending: 4, approved: 1, ignored: 2 });
    expect(services.transactions.statusCounts({ account_id: [gold.id] })).toEqual({
      pending: 0,
      approved: 0,
      ignored: 1,
    });
    expect(services.transactions.statusCounts({ search: 'Groceries' })).toEqual({
      pending: 0,
      approved: 1,
      ignored: 0,
    });
  });

  it('ignore marks pending transactions, skips those with records, and restore ends it', () => {
    const { services, food, tx, statusOf, link } = linksSetup();
    link('Purchase', 'expenses', { original_amount: 5, category_id: food.id });

    expect(services.transactions.ignore([tx('Card check'), tx('Groceries'), tx('Purchase')])).toEqual({
      ok: true,
      data: { ignored: 2, skipped: 1 },
    });
    expect([statusOf(tx('Card check')), statusOf(tx('Groceries')), statusOf(tx('Purchase'))]).toEqual([
      'ignored',
      'ignored',
      'pending',
    ]);

    expect(services.transactions.restore({ status: ['ignored'] })).toEqual({ restored: 2 });
    expect(statusOf(tx('Card check'))).toBe('pending');
  });

  it('status_at is the time of the ignore, or of the newest record, and sorts the list', () => {
    const db = memoryDb();
    const { services, food, tx, link } = linksSetup(db);
    const at = Math.floor(NOW.getTime() / 1000);
    const writeCreatedAtThatSqliteStampsByItsOwnClock = (id: number, seconds: number) =>
      db.update(expenses).set({ created_at: seconds }).where(eq(expenses.id, id)).run();

    unwrap(services.transactions.ignore([tx('Card check')]));
    writeCreatedAtThatSqliteStampsByItsOwnClock(
      link('Groceries', 'expenses', { original_amount: 45, category_id: food.id }).id,
      at + 20,
    );
    writeCreatedAtThatSqliteStampsByItsOwnClock(
      link('Purchase', 'expenses', { original_amount: 105, category_id: food.id }).id,
      at + 10,
    );

    const listed = services.transactions.list({
      currency: 'EUR',
      sortBy: 'status_at',
      sortOrder: 'desc',
      status: ['approved', 'ignored'],
    });
    expect(listed.items.map((item) => [item.bank_description, item.status_at])).toEqual([
      ['Groceries', at + 20],
      ['Purchase', at + 10],
      ['Card check', at],
    ]);
  });

  it('a list, an ignore, and the relations of 40,000 ids, more than the 32,766 values SQLite takes in one query, answer', () => {
    const { services, tx, link } = linksSetup();
    const ids = [tx('Card check'), ...Array.from({ length: 40_000 }, (_, i) => 1_000_000 + i)];
    link('Groceries', 'expenses', {
      original_amount: 45,
      category_id: unwrap(services.categories.create({ name: 'Rent' })).id,
    });
    const many = [tx('Groceries'), ...ids];

    expect(services.transactions.relations(many)).toEqual([
      { table: 'expenses', count: 1, currencies: [] },
      { table: 'statement_imports', count: 1, currencies: [] },
    ]);

    expect(services.transactions.list({ id: ids, currency: 'EUR' }).items.map((t) => t.bank_description)).toEqual([
      'Card check',
    ]);
    expect(services.transactions.list({ id: ids }).total).toBe(1);
    expect(unwrap(services.transactions.ignore(ids))).toEqual({ ignored: 1, skipped: 0 });
    expect(services.transactions.list({ status: ['ignored'], currency: 'EUR' }).total).toBe(1);
  });

  it('a transaction with an open review is pending in the list, the counts of the tabs, and the filters Status, Proposal, and Level, and its row says why', () => {
    const { services, approved, save, tx } = reviewsSetup();
    approved('SILPO', { bank_description: 'Later', date: '2026-03-12' });
    save({ periods: [MARCH] });
    const listed = (options: Parameters<typeof services.transactions.list>[0]) =>
      services.transactions.list({ size: 10, ...options }).items.map((row) => [row.bank_description, row.review]);

    for (const currency of [undefined, 'EUR']) {
      expect(listed({ currency, status: ['pending'] })).toEqual([['SILPO', 'vacation']]);
      expect(listed({ currency, status: ['approved'] })).toEqual([['Later', null]]);
      expect(listed({ currency, proposal: ['expenses'] })).toEqual([['SILPO', 'vacation']]);
      expect(listed({ currency, level: ['choice'] })).toEqual([['SILPO', 'vacation']]);
      expect(services.transactions.list({ currency, id: [tx('SILPO')] }).items[0]).toMatchObject({
        status: 'pending',
        records: 1,
        approval_source: null,
        proposal: { label: '2 options', level: 'choice' },
      });
    }
    expect(services.transactions.statusCounts({})).toEqual({ pending: 1, approved: 1, ignored: 0 });
    expect(services.rules.list({ kind: ['builtin'] }).items.find((rule) => rule.kind === 'vacation')).toMatchObject({
      pending: 1,
      conflicts: 0,
    });
  });

  it('a transaction with an open review of the bank is pending in the list, the counts of the tabs, and the filters Status, Proposal, and Level, and its row gives the reason', () => {
    const { services, approved, bank, txOf } = bankSetup();
    approved({ id: 'T1', description: 'SILPO' }, { id: 'T2', description: 'SILPO 2' });
    bank({ id: 'T1', description: 'UBER' });
    const listed = (options: Parameters<typeof services.transactions.list>[0]) =>
      services.transactions.list({ size: 10, ...options }).items.map((row) => [row.bank_transaction_id, row.review]);

    for (const currency of [undefined, 'EUR']) {
      expect(listed({ currency, status: ['pending'] })).toEqual([['T1', 'bank']]);
      expect(listed({ currency, status: ['approved'] })).toEqual([['T2', null]]);
      expect(listed({ currency, proposal: ['expenses'] })).toEqual([['T1', 'bank']]);
      expect(listed({ currency, level: ['choice'] })).toEqual([['T1', 'bank']]);
      expect(services.transactions.list({ currency, id: [txOf('T1')] }).items[0]).toMatchObject({
        status: 'pending',
        records: 1,
        proposal: { label: '2 options', level: 'choice' },
      });
    }
    expect(services.transactions.statusCounts({})).toEqual({ pending: 1, approved: 1, ignored: 0 });
    expect(services.rules.list({ size: 10 }).items.find((rule) => rule.name === 'Rule UBER')).toMatchObject({
      pending: 1,
      conflicts: 0,
    });
  });

  it('an approved synced transaction a file only fills stays approved when the rules give it the same result', () => {
    const { services, mono, bank, txOf } = bankSetup();
    const header = [
      'bank_transaction_id',
      'bank_description',
      'original_amount',
      'original_currency',
      'date',
      'account_number',
    ];
    const columns = Object.fromEntries(header.map((key) => [key, key]));
    const synced = services.transactions.importStatement(
      [{ name: 'Sync', rows: [header, ['T1', 'SILPO', '-10', 'EUR', '2026-03-03', '26201234']], columns }],
      { institution_id: mono.id, file_name: 'Monobank sync', fetched: true },
    );
    expect(synced.ok).toBe(true);
    unwrap(services.proposals.approve(txOf('T1')));

    const filled = bank({ id: 'T1', description: 'SILPO', bank_category: 'Food' });

    expect([filled.updated, filled.changed]).toEqual([1, 0]);
    expect(services.transactions.list({ id: [txOf('T1')], currency: 'EUR' }).items[0]).toMatchObject({
      status: 'approved',
      review: null,
    });
  });
});
