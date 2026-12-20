import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { approvalsSetup, byHand, refundOf, transferOf, unwrap } from './helpers';
import type { ApprovalsSetup } from './helpers';

const moveTheClockOfTheWritesOn = () => vi.setSystemTime(Date.now() + 60_000);

beforeEach(() => vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-06-15T10:00:00Z') }));
afterEach(() => vi.useRealTimers());

function editToSubscriptions(setup: ApprovalsSetup, description: string, values: Record<string, unknown> = {}) {
  moveTheClockOfTheWritesOn();
  const [expense] = setup.records(description);
  unwrap(setup.services.expenses.update(expense.id, { category_id: setup.subscriptions.id, ...values }));
}

const IN = { bank_description: 'In', original_amount: 500, date: '2026-03-04', account_number: '11112222' };

const editedOf = (setup: ApprovalsSetup, description: string) =>
  setup.services.approvals.of(setup.tx(description))?.edited;

describe('ApprovalService.undo: edited records', () => {
  it('undo of a selection leaves a record edited after its approval, and counts it as kept', () => {
    const setup = approvalsSetup();
    setup.spend('SILPO 1', 'SILPO 2');
    setup.ruleFor('SILPO');
    setup.batch('SILPO 1', 'SILPO 2');
    editToSubscriptions(setup, 'SILPO 2');

    expect(setup.undo(['SILPO 1', 'SILPO 2'])).toMatchObject({ undone: 1, edited: 0, kept: 1, manual: 0 });

    expect(['SILPO 1', 'SILPO 2'].map(setup.status)).toEqual(['pending', 'approved']);
    expect(setup.records('SILPO 2')[0].label).toBe('Subscriptions');
  });

  it('undo with edited records deletes an edited record too, and counts it', () => {
    const setup = approvalsSetup();
    setup.spend('SILPO 1', 'SILPO 2');
    setup.ruleFor('SILPO');
    setup.batch('SILPO 1', 'SILPO 2');
    editToSubscriptions(setup, 'SILPO 2');

    expect(setup.undo(['SILPO 1', 'SILPO 2'], { edited: true })).toMatchObject({ undone: 2, edited: 1, kept: 0 });
    expect(setup.status('SILPO 2')).toBe('pending');
  });

  it('an edited refund keeps its purchase in an undo of a selection', () => {
    const setup = approvalsSetup();
    refundOf(setup);
    setup.batch('SILPO', 'SILPO back');
    moveTheClockOfTheWritesOn();
    const [refund] = setup.records('SILPO back');
    unwrap(setup.services.expenses.update(refund.id, { description: 'Returned' }));

    expect(setup.undo(['SILPO', 'SILPO back'])).toMatchObject({ undone: 0, kept: 2 });
    expect(setup.undo(['SILPO'])).toMatchObject({ undone: 0, kept: 1 });
    expect(['SILPO', 'SILPO back'].map(setup.status)).toEqual(['approved', 'approved']);
  });

  it('an edited purchase keeps its refund when both are selected, and the refund alone is undone', () => {
    const setup = approvalsSetup();
    refundOf(setup);
    setup.batch('SILPO', 'SILPO back');
    moveTheClockOfTheWritesOn();
    const [purchase] = setup.records('SILPO');
    unwrap(setup.services.expenses.update(purchase.id, { description: 'Week' }));

    expect(setup.undo(['SILPO', 'SILPO back'])).toMatchObject({ undone: 0, kept: 2 });
    expect(setup.undo(['SILPO back'])).toMatchObject({ undone: 1, kept: 0 });
  });

  it('a bulk update makes a record edited', () => {
    const setup = approvalsSetup();
    setup.spend('SILPO 1');
    setup.ruleFor('SILPO');
    setup.batch('SILPO 1');
    moveTheClockOfTheWritesOn();
    unwrap(
      setup.services.expenses.batchUpdate([setup.records('SILPO 1')[0].id], { category_id: setup.subscriptions.id }),
    );

    expect(setup.undo(['SILPO 1'])).toMatchObject({ undone: 0, kept: 1 });
  });

  function followSetup() {
    const setup = approvalsSetup();
    const row = { bank_description: 'SILPO 1', bank_transaction_id: 'TX-1' };
    setup.spend(row);
    setup.ruleFor('SILPO');
    setup.batch('SILPO 1');
    const change = () => {
      moveTheClockOfTheWritesOn();
      return setup.spend({ ...row, original_amount: -12 });
    };
    const edited = () => setup.services.approvals.of(setup.tx('SILPO 1'))?.edited;
    return { ...setup, change, edited };
  }

  it('a record that followed its transaction changed by an import is not edited, and undo of a selection takes it', () => {
    const setup = followSetup();

    setup.change();

    expect(setup.records('SILPO 1')[0].original_amount).toBe(12);
    expect(setup.edited()).toBe(false);
    expect(setup.undo(['SILPO 1'])).toMatchObject({ undone: 1, kept: 0 });
  });

  it('a record edited before its transaction changed stays edited', () => {
    const setup = followSetup();
    editToSubscriptions(setup, 'SILPO 1');

    setup.change();

    expect(setup.edited()).toBe(true);
    expect(setup.undo(['SILPO 1'])).toMatchObject({ undone: 0, kept: 1 });
  });

  it('the undo of an import that changed a transaction does not make its record edited', () => {
    const setup = followSetup();
    const { statement_import_id } = setup.change();
    moveTheClockOfTheWritesOn();

    unwrap(setup.services.statementImports.batchDelete([statement_import_id as number]));

    expect(setup.records('SILPO 1')[0].original_amount).toBe(10);
    expect(setup.edited()).toBe(false);
  });

  it('an automatic other side is not edited when an import changes the transaction whose side was made by hand', () => {
    const setup = approvalsSetup();
    const out = { bank_description: 'Out', original_amount: -500, bank_transaction_id: 'TX-1' };
    setup.spend(out);
    byHand(setup, 'Out', 'transfers', { type: 'transfer' });
    setup.file(setup.privat, [IN]);
    setup.approve('In');
    moveTheClockOfTheWritesOn();

    setup.spend({ ...out, date: '2026-03-02' });

    expect(editedOf(setup, 'In')).toBe(false);
    expect(setup.undo(['In'])).toMatchObject({ undone: 1, kept: 0 });
  });

  it('a fee of a transfer made by hand is not edited when Approve gives the transfer its other side', () => {
    const setup = approvalsSetup();
    const usd = { original_currency: 'USD' };
    const trading = { ...usd, account_number: '33334444', date: '2026-03-08' };
    setup.file(setup.xtb, [
      { ...trading, bank_description: 'In', original_amount: 1000, bank_commission_amount: 2 },
      { ...trading, bank_description: 'Fee', original_amount: -2 },
    ]);
    byHand(setup, 'In', 'transfers', { type: 'transfer' });
    setup.approve('Fee');
    setup.file(setup.mono, [
      { ...usd, bank_description: 'Out', original_amount: -1000, account_number: '26205678', date: '2026-03-07' },
    ]);
    moveTheClockOfTheWritesOn();

    setup.approve('Out');

    expect(editedOf(setup, 'Fee')).toBe(false);
  });

  it('a record is not edited when the transaction of the other side of its transfer goes, by the undo of its import or by a delete', () => {
    for (const remove of [
      ({ services }: ApprovalsSetup, importId: number) => services.statementImports.batchDelete([importId]),
      ({ services, tx }: ApprovalsSetup) => services.transactions.batchDelete([tx('In')]),
    ]) {
      const setup = approvalsSetup();
      setup.spend({ bank_description: 'Out', original_amount: -500 });
      const { statement_import_id } = setup.file(setup.privat, [IN]);
      setup.approve('Out');
      moveTheClockOfTheWritesOn();

      unwrap<unknown>(remove(setup, statement_import_id as number));

      expect(editedOf(setup, 'Out')).toBe(false);
      expect(setup.undo(['Out'])).toMatchObject({ undone: 1, kept: 0 });
    }
  });

  it('a link made by hand makes a refund edited', () => {
    const setup = approvalsSetup();
    refundOf(setup);
    setup.batch('SILPO', 'SILPO back');
    setup.spend({ bank_description: 'Other', original_amount: -60, date: '2026-03-01' });
    const other = byHand(setup, 'Other', 'expenses', { category_id: setup.groceries.id });
    moveTheClockOfTheWritesOn();
    unwrap(setup.services.refunds.link('expenses', setup.records('SILPO back')[0].id, other.id));

    expect(setup.undo(['SILPO back'])).toMatchObject({ undone: 0, kept: 1 });
  });

  it('a merge made by hand makes the side that stays in its transfer edited too, and undo of a selection leaves it', () => {
    const setup = approvalsSetup();
    setup.spend({ bank_description: 'Out', original_amount: -500 });
    setup.ruleFor('Out', { results: [{ action: 'create', table: 'transfers', transfer_type: 'transfer' }] });
    setup.approve('Out');
    setup.file(setup.privat, [IN]);
    byHand(setup, 'In', 'transfers', { type: 'transfer' });
    moveTheClockOfTheWritesOn();

    unwrap(setup.services.transfers.merge(setup.records('Out')[0].id, setup.records('In')[0].id));

    expect(editedOf(setup, 'Out')).toBe(true);
    expect(setup.undo(['Out'])).toMatchObject({ undone: 0, kept: 1 });
  });

  it('a split made by hand makes both sides edited', () => {
    const setup = approvalsSetup();
    transferOf(setup);
    setup.approve('Out');
    moveTheClockOfTheWritesOn();

    unwrap(setup.services.transfers.split(setup.records('Out')[0].id));

    expect(['Out', 'In'].map((each) => editedOf(setup, each))).toEqual([true, true]);
  });

  it('a record Approve itself linked or merged is not edited, also one approved earlier that got its other side, and its fee', () => {
    const setup = approvalsSetup();
    const usd = { original_currency: 'USD', account_number: '33334444' };
    const laterDateOfTheTransferApprovedFirst = '2026-03-08';
    const date = laterDateOfTheTransferApprovedFirst;
    setup.file(setup.xtb, [
      { ...usd, bank_description: 'In', original_amount: 1000, bank_commission_amount: 2, date },
      { ...usd, bank_description: 'Fee', original_amount: -2, date },
    ]);
    setup.ruleFor('In', { results: [{ action: 'create', table: 'transfers', transfer_type: 'transfer' }] });
    setup.batch('In', 'Fee');
    setup.file(setup.mono, [
      {
        bank_description: 'Out',
        original_amount: -1000,
        original_currency: 'USD',
        account_number: '26205678',
        date: '2026-03-07',
      },
    ]);
    moveTheClockOfTheWritesOn();
    setup.approve('Out');
    moveTheClockOfTheWritesOn();

    expect(setup.undo(['In', 'Fee', 'Out'])).toMatchObject({ undone: 3, kept: 0 });
  });

  it('a transfer edited before it got its other side stays edited', () => {
    const setup = approvalsSetup();
    setup.spend({ bank_description: 'Out', original_amount: -500 });
    setup.ruleFor('Out', { results: [{ action: 'create', table: 'transfers', transfer_type: 'transfer' }] });
    setup.approve('Out');
    moveTheClockOfTheWritesOn();
    unwrap(setup.services.transfers.update(setup.records('Out')[0].id, { sent_description: 'Savings' }));
    setup.file(setup.privat, [
      { bank_description: 'In', original_amount: 500, date: '2026-03-04', account_number: '11112222' },
    ]);
    moveTheClockOfTheWritesOn();
    setup.approve('In');

    expect(setup.undo(['In'])).toMatchObject({ undone: 0, kept: 1 });
  });

  it('new rates do not make a record edited', () => {
    const setup = approvalsSetup();
    transferOf(setup);
    setup.approve('Out');
    moveTheClockOfTheWritesOn();
    unwrap(setup.services.rates.create({ date: '2026-03-03', from_currency: 'EUR', to_currency: 'USD', rate: 1.1 }));

    expect(setup.undo(['Out'])).toMatchObject({ undone: 2, kept: 0 });
  });

  it('a split of a record an approval made makes it edited, and undo of a selection leaves it and its part', () => {
    const setup = approvalsSetup();
    setup.spend('SILPO 1', 'SILPO 2');
    setup.ruleFor('SILPO');
    setup.batch('SILPO 1', 'SILPO 2');
    moveTheClockOfTheWritesOn();
    const [expense] = setup.records('SILPO 2');

    unwrap(
      setup.services.transactionLinks.split('expenses', expense.id, {
        original_amount: 4,
        category_id: setup.subscriptions.id,
      }),
    );

    expect(editedOf(setup, 'SILPO 2')).toBe(true);
    expect(setup.undo(['SILPO 1', 'SILPO 2'])).toMatchObject({ undone: 1, kept: 1 });
    expect(['SILPO 1', 'SILPO 2'].map(setup.status)).toEqual(['pending', 'approved']);
    expect(setup.records('SILPO 2').map((record) => [record.label, record.original_amount])).toEqual([
      ['Groceries', 6],
      ['Subscriptions', 4],
    ]);
  });

  it('undo approval of one transaction deletes the record the approval made and leaves the part, and the transaction is pending', () => {
    const setup = approvalsSetup();
    setup.spend('SILPO');
    setup.ruleFor('SILPO');
    setup.approve('SILPO');
    moveTheClockOfTheWritesOn();
    const [expense] = setup.records('SILPO');
    unwrap(
      setup.services.transactionLinks.split('expenses', expense.id, {
        original_amount: 4,
        category_id: setup.subscriptions.id,
      }),
    );

    expect(setup.undo(['SILPO'], { edited: true })).toMatchObject({ undone: 1, edited: 1, kept: 0 });

    expect(setup.status('SILPO')).toBe('pending');
    expect(setup.records('SILPO').map((record) => [record.label, record.original_amount])).toEqual([
      ['Subscriptions', 4],
    ]);
  });
});
