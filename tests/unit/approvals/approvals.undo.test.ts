import { sql } from 'drizzle-orm';
import { describe, expect, it } from 'vitest';
import { memoryDb } from '@db';
import { approvalsSetup, byHand, unwrap } from './helpers';

describe('ApprovalService.undo', () => {
  it('undo of an approved transaction deletes the record Approve made, and the transaction is pending with its proposal again', () => {
    const setup = approvalsSetup();
    setup.spend('SILPO 1');
    setup.ruleFor('SILPO');
    setup.approve('SILPO 1');

    expect(setup.undo(['SILPO 1'])).toEqual({
      status: 'pending',
      undone: 1,
      restored: 0,
      linked: 0,
      edited: 0,
      recategorized: 0,
      replaced: 0,
      kept: 0,
      manual: 0,
      records: [{ table: 'expenses', count: 1, currencies: [] }],
    });

    expect(setup.status('SILPO 1')).toBe('pending');
    expect(setup.services.expenses.list({}).total).toBe(0);
    expect(setup.shown('SILPO 1')).toEqual(['Expense · Groceries', 'sure']);
  });

  it('undo of a selection undoes every approved transaction of it, by ids and by the filters of the list without the excluded ones', () => {
    const setup = approvalsSetup();
    setup.spend('SILPO 1', 'SILPO 2', 'SILPO 3', 'SILPO 4');
    setup.ruleFor('SILPO');
    setup.batch('SILPO 1', 'SILPO 2', 'SILPO 3', 'SILPO 4');

    expect(setup.undo(['SILPO 1', 'SILPO 2']).undone).toBe(2);
    const filter = { status: ['approved' as const], excludeIds: [setup.tx('SILPO 4')] };
    expect(unwrap(setup.services.approvals.undo(filter)).undone).toBe(1);

    expect(['SILPO 1', 'SILPO 2', 'SILPO 3', 'SILPO 4'].map(setup.status)).toEqual([
      'pending',
      'pending',
      'pending',
      'approved',
    ]);
  });

  it('undo of an approval deletes its records and restores what it ignored, and leaves what was ignored by hand or by another approval', () => {
    const setup = approvalsSetup();
    setup.spend('SILPO 1', 'Check 1', 'Check 2', 'Check 3', 'Check 4');
    setup.ruleFor('SILPO');
    setup.ruleFor('Check', { results: [{ action: 'ignore' }] });
    const { approval_id } = setup.batch('SILPO 1', 'Check 1', 'Check 2');
    setup.batch('Check 3');
    unwrap(setup.services.transactions.ignore([setup.tx('Check 4')]));
    setup.services.transactions.restore([setup.tx('Check 2')]);
    setup.clock.add(60);
    unwrap(setup.services.transactions.ignore([setup.tx('Check 2')]));

    const selection = { approval_id: [approval_id as number] };
    const counts = {
      undone: 2,
      restored: 1,
      linked: 0,
      edited: 0,
      recategorized: 0,
      replaced: 0,
      kept: 0,
      manual: 0,
      records: [{ table: 'expenses', count: 1, currencies: [] }],
    };
    expect(setup.services.approvals.undoCounts(selection)).toEqual(counts);
    expect(setup.status('Check 1')).toBe('ignored');
    expect(unwrap(setup.services.approvals.undo(selection))).toEqual({ ...counts, status: 'pending' });

    expect(['SILPO 1', 'Check 1', 'Check 2', 'Check 3', 'Check 4'].map(setup.status)).toEqual([
      'pending',
      'pending',
      'ignored',
      'ignored',
      'ignored',
    ]);
    expect(setup.services.transactions.list(selection).total).toBe(0);
  });

  it('undo of the automatic approval of an import makes its transactions pending and restores the ignored ones', () => {
    const setup = approvalsSetup();
    setup.ruleFor('Streaming', { auto_approve: true });
    setup.ruleFor('Check', { results: [{ action: 'ignore' }], auto_approve: true });
    const { auto_approved } = setup.spend('Streaming', 'Check');
    expect(['Streaming', 'Check'].map(setup.status)).toEqual(['approved', 'ignored']);

    const undone = unwrap(setup.services.approvals.undo({ approval_id: [auto_approved?.approval_id as number] }));

    expect(undone).toMatchObject({ undone: 2, restored: 1 });
    expect(['Streaming', 'Check'].map(setup.status)).toEqual(['pending', 'pending']);
    expect(['Streaming', 'Check'].map(setup.shown)).toEqual([
      ['Expense · Groceries', 'sure'],
      ['Ignore', 'sure'],
    ]);
    expect(setup.services.expenses.list({}).total).toBe(0);
  });

  it('undo of an approval with a key makes its transactions pending with the same matches again', () => {
    const setup = approvalsSetup();
    const { services, groceries, subscriptions, tx, proposalOf } = setup;
    setup.spend('SILPO 1', 'ATB 1');
    setup.ruleFor('SILPO', {
      results: [
        { action: 'create', table: 'expenses', category_id: groceries.id },
        { action: 'create', table: 'expenses', category_id: subscriptions.id },
      ],
    });
    setup.ruleFor('ATB');
    const descriptions = ['SILPO 1', 'ATB 1'];
    const before = descriptions.map(proposalOf);
    const key = before[1]?.matches[0].key;
    const { approval_id } = unwrap(services.proposals.batchApprove(descriptions.map(tx), key));
    expect(descriptions.map(setup.status)).toEqual(['approved', 'approved']);

    expect(unwrap(services.approvals.undo({ approval_id: [approval_id as number] }))).toMatchObject({ undone: 2 });

    expect(descriptions.map(setup.status)).toEqual(['pending', 'pending']);
    expect(descriptions.map(proposalOf)).toEqual(before);
  });

  it('undo leaves a record made by New record, and counts its transaction as made by hand', () => {
    const setup = approvalsSetup();
    setup.spend('SILPO 1', 'Coffee');
    setup.ruleFor('SILPO');
    setup.approve('SILPO 1');
    byHand(setup, 'Coffee', 'expenses', { category_id: setup.groceries.id });

    expect(setup.undo(['SILPO 1', 'Coffee'])).toMatchObject({ undone: 1, manual: 1 });
    expect(setup.status('Coffee')).toBe('approved');
  });

  it('undo leaves a record made by hand after the record of the approval was deleted', () => {
    const setup = approvalsSetup();
    setup.spend('SILPO 1');
    setup.ruleFor('SILPO');
    setup.approve('SILPO 1');
    const [expense] = setup.records('SILPO 1');
    unwrap(setup.services.expenses.delete(expense.id));
    byHand(setup, 'SILPO 1', 'expenses', { category_id: setup.groceries.id });

    expect(setup.undo(['SILPO 1'])).toMatchObject({ undone: 0, manual: 1, records: [] });
    expect(setup.status('SILPO 1')).toBe('approved');
  });

  it('a transaction approved again after an undo is undone again', () => {
    const setup = approvalsSetup();
    setup.spend('SILPO 1');
    setup.ruleFor('SILPO');
    setup.approve('SILPO 1');
    setup.undo(['SILPO 1']);
    setup.approve('SILPO 1');

    expect(setup.undo(['SILPO 1']).undone).toBe(1);
    expect(setup.status('SILPO 1')).toBe('pending');
  });

  it('undo of a transaction whose amount was split by hand deletes only the record of the approval', () => {
    const setup = approvalsSetup();
    setup.spend('SILPO 1');
    setup.ruleFor('SILPO');
    setup.approve('SILPO 1');
    const [first] = setup.records('SILPO 1');
    unwrap(setup.services.expenses.update(first.id, { original_amount: 7 }));
    const second = byHand(setup, 'SILPO 1', 'expenses', { category_id: setup.subscriptions.id });

    expect(setup.undo(['SILPO 1'], { edited: true }).undone).toBe(1);
    expect(setup.records('SILPO 1').map((record) => record.id)).toEqual([second.id]);
    expect(setup.status('SILPO 1')).toBe('pending');
  });

  it('undo of a trade leaves the stock Approve added', () => {
    const setup = approvalsSetup();
    setup.file(setup.xtb, [
      {
        bank_description: 'Buy',
        original_amount: -1000,
        original_currency: 'USD',
        account_number: '33334444',
        bank_asset: 'VWCE',
        bank_quantity: 10,
      },
    ]);
    setup.ruleFor('Buy', { results: [{ action: 'create', table: 'investments' }] });
    setup.approve('Buy');

    setup.undo(['Buy']);

    expect(setup.services.investments.list({}).total).toBe(0);
    expect(setup.services.stocks.list({}).items.map((stock) => stock.ticker)).toEqual(['VWCE']);
  });

  it('undoCounts answers what undo then does, and writes nothing', () => {
    const setup = approvalsSetup();
    setup.spend('SILPO 1', 'SILPO 2', 'Coffee');
    setup.ruleFor('SILPO');
    setup.batch('SILPO 1', 'SILPO 2');
    byHand(setup, 'Coffee', 'expenses', { category_id: setup.groceries.id });
    const ids = ['SILPO 1', 'SILPO 2', 'Coffee'].map(setup.tx);

    const counts = setup.services.approvals.undoCounts(ids);

    expect(counts).toMatchObject({ undone: 2, manual: 1 });
    expect(setup.services.expenses.list({}).total).toBe(3);
    expect(unwrap(setup.services.approvals.undo(ids))).toEqual({ ...counts, status: 'pending' });
  });

  it('an undo that a table refuses changes nothing and answers the reason', () => {
    const db = memoryDb();
    const setup = approvalsSetup(db);
    setup.spend('SILPO 1', 'SILPO 2');
    setup.ruleFor('SILPO');
    setup.batch('SILPO 1', 'SILPO 2');
    const [second] = setup.records('SILPO 2');
    db.run(
      sql.raw(
        `create trigger keep_expense before delete on expenses when old.id = ${second.id} begin select raise(abort, 'This expense stays'); end`,
      ),
    );

    const result = setup.services.approvals.undo(['SILPO 1', 'SILPO 2'].map(setup.tx));

    expect(result).toMatchObject({ ok: false });
    expect(result.ok ? '' : result.issues[0].message).toContain('This expense stays');
    expect(['SILPO 1', 'SILPO 2'].map(setup.status)).toEqual(['approved', 'approved']);
  });

  it('undo of the approval that opened a debt deletes the debt, and is refused while the debt has a repayment', () => {
    const setup = approvalsSetup();
    const { services, spend, ruleFor, approve, undo, status, tx } = setup;
    spend('Anna lent', { bank_description: 'Anna back', original_amount: 10, date: '2026-03-05' });
    ruleFor('Anna lent', { results: [{ action: 'create', table: 'debts', debt_direction: 'lent' }] });
    approve('Anna lent');
    expect(services.debts.list().total).toBe(1);
    undo(['Anna lent']);
    expect(services.debts.list().total).toBe(0);
    expect(status('Anna lent')).toBe('pending');

    approve('Anna lent');
    const [debt] = services.debts.list().items;
    unwrap(
      services.transactionLinks.create(tx('Anna back'), 'debt_records', {
        kind: 'repayment',
        debt_id: debt.id,
        original_amount: 10,
      }),
    );
    expect(services.approvals.undo([tx('Anna lent')])).toEqual({
      ok: false,
      issues: [{ message: 'Debt has repayments' }],
    });
    expect(status('Anna lent')).toBe('approved');
    expect(services.debts.get(debt.id)).toMatchObject({ repaid: 10 });
  });
});
