import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { approvalsSetup, byHand, refundOf, transferOf, unwrap } from './helpers';
import type { ApprovalsSetup } from './helpers';

/** The clock of the writes moves on, so a write after an approval has a later time. */
const later = () => vi.setSystemTime(Date.now() + 60_000);

beforeEach(() => vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-06-15T10:00:00Z') }));
afterEach(() => vi.useRealTimers());

/** The expense Approve made of a transaction gets the category Subscriptions. */
function edit(setup: ApprovalsSetup, description: string, values: Record<string, unknown> = {}) {
  later();
  const [expense] = setup.records(description);
  unwrap(setup.services.expenses.update(expense.id, { category_id: setup.subscriptions.id, ...values }));
}

describe('ApprovalService.undo: changed records', () => {
  it('undo of a selection leaves a record edited after its approval, and counts it as kept', () => {
    const setup = approvalsSetup();
    setup.spend('SILPO 1', 'SILPO 2');
    setup.ruleFor('SILPO');
    setup.batch('SILPO 1', 'SILPO 2');
    edit(setup, 'SILPO 2');

    expect(setup.undo(['SILPO 1', 'SILPO 2'])).toMatchObject({ undone: 1, changed: 0, kept: 1, manual: 0 });

    expect(['SILPO 1', 'SILPO 2'].map(setup.status)).toEqual(['pending', 'approved']);
    expect(setup.records('SILPO 2')[0].label).toBe('Subscriptions');
  });

  it('undo with changed records deletes an edited record too, and counts it', () => {
    const setup = approvalsSetup();
    setup.spend('SILPO 1', 'SILPO 2');
    setup.ruleFor('SILPO');
    setup.batch('SILPO 1', 'SILPO 2');
    edit(setup, 'SILPO 2');

    expect(setup.undo(['SILPO 1', 'SILPO 2'], { changed: true })).toMatchObject({ undone: 2, changed: 1, kept: 0 });
    expect(setup.status('SILPO 2')).toBe('pending');
  });

  it('an edited refund keeps its purchase in an undo of a selection', () => {
    const setup = approvalsSetup();
    refundOf(setup);
    setup.batch('SILPO', 'SILPO back');
    later();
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
    later();
    const [purchase] = setup.records('SILPO');
    unwrap(setup.services.expenses.update(purchase.id, { description: 'Week' }));

    expect(setup.undo(['SILPO', 'SILPO back'])).toMatchObject({ undone: 0, kept: 2 });
    expect(setup.undo(['SILPO back'])).toMatchObject({ undone: 1, kept: 0 });
  });

  it.each([
    [
      'a bulk update',
      (setup: ApprovalsSetup, id: number) =>
        unwrap(setup.services.expenses.batchUpdate([id], { category_id: setup.subscriptions.id })),
    ],
    [
      'an import that changed the transaction',
      (setup: ApprovalsSetup) =>
        setup.spend({ bank_description: 'SILPO 1', original_amount: -12, bank_transaction_id: 'TX-1' }),
    ],
  ])('%s makes a record changed', (_name, change) => {
    const setup = approvalsSetup();
    setup.spend({ bank_description: 'SILPO 1', bank_transaction_id: 'TX-1' });
    setup.ruleFor('SILPO');
    setup.batch('SILPO 1');
    later();
    change(setup, setup.records('SILPO 1')[0].id);

    expect(setup.undo(['SILPO 1'])).toMatchObject({ undone: 0, kept: 1 });
  });

  it('a link made by hand makes a refund changed', () => {
    const setup = approvalsSetup();
    refundOf(setup);
    setup.batch('SILPO', 'SILPO back');
    setup.spend({ bank_description: 'Other', original_amount: -60, date: '2026-03-01' });
    const other = byHand(setup, 'Other', 'expenses', { category_id: setup.groceries.id });
    later();
    unwrap(setup.services.refunds.link('expenses', setup.records('SILPO back')[0].id, other.id));

    expect(setup.undo(['SILPO back'])).toMatchObject({ undone: 0, kept: 1 });
  });

  it('a record Approve itself linked or merged is not changed, also one approved earlier that got its other side, and its fee', () => {
    const setup = approvalsSetup();
    const usd = { original_currency: 'USD', account_number: '33334444' };
    // The transfer approved first has the later date, so the merge moves it and its fee to the other one.
    setup.file(setup.xtb, [
      { ...usd, bank_description: 'In', original_amount: 1000, bank_commission_amount: 2, date: '2026-03-08' },
      { ...usd, bank_description: 'Fee', original_amount: -2, date: '2026-03-08' },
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
    later();
    setup.approve('Out');
    later();

    expect(setup.undo(['In', 'Fee', 'Out'])).toMatchObject({ undone: 3, kept: 0 });
  });

  it('a transfer changed before it got its other side stays changed', () => {
    const setup = approvalsSetup();
    setup.spend({ bank_description: 'Out', original_amount: -500 });
    setup.ruleFor('Out', { results: [{ action: 'create', table: 'transfers', transfer_type: 'transfer' }] });
    setup.approve('Out');
    later();
    unwrap(setup.services.transfers.update(setup.records('Out')[0].id, { sent_description: 'Savings' }));
    setup.file(setup.privat, [
      { bank_description: 'In', original_amount: 500, date: '2026-03-04', account_number: '11112222' },
    ]);
    later();
    setup.approve('In');

    expect(setup.undo(['In'])).toMatchObject({ undone: 0, kept: 1 });
  });

  it('new rates do not make a record changed', () => {
    const setup = approvalsSetup();
    transferOf(setup);
    setup.approve('Out');
    later();
    unwrap(setup.services.rates.create({ date: '2026-03-03', from_currency: 'EUR', to_currency: 'USD', rate: 1.1 }));

    expect(setup.undo(['Out'])).toMatchObject({ undone: 2, kept: 0 });
  });
});
