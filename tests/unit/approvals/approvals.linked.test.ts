import { describe, expect, it } from 'vitest';
import { approvalsSetup, byHand, incomeOf, refundOf, transferOf, unwrap } from './helpers';

describe('ApprovalService.undo: linked approvals', () => {
  it('undo of one side of a transfer makes both transactions pending when Approve made both sides', () => {
    const setup = approvalsSetup();
    transferOf(setup);
    setup.approve('Out');

    expect(setup.undo(['In'])).toMatchObject({
      undone: 2,
      linked: 1,
      records: [{ table: 'transfer_sides', count: 2 }],
    });

    expect(['Out', 'In'].map(setup.status)).toEqual(['pending', 'pending']);
    expect(setup.services.transfers.list({}).total).toBe(0);
  });

  it('undo of a side added to a transfer approved earlier undoes the earlier approval too', () => {
    const setup = approvalsSetup();
    setup.spend({ bank_description: 'Out', original_amount: -500 });
    setup.ruleFor('Out', { results: [{ action: 'create', table: 'transfers', transfer_type: 'transfer' }] });
    setup.approve('Out');
    setup.file(setup.privat, [
      { bank_description: 'In', original_amount: 500, date: '2026-03-04', account_number: '11112222' },
    ]);
    setup.approve('In');
    expect(setup.services.transfers.list({}).total).toBe(1);

    expect(setup.undo(['In'])).toMatchObject({ undone: 2, linked: 1 });
    expect(['Out', 'In'].map(setup.status)).toEqual(['pending', 'pending']);
  });

  it('undo of a side leaves the other side as a transfer of one side when it was made by hand', () => {
    const setup = approvalsSetup();
    transferOf(setup);
    byHand(setup, 'Out', 'transfers', { type: 'transfer' });
    setup.approve('In');

    expect(setup.undo(['In'])).toMatchObject({ undone: 1, linked: 0 });

    expect(['Out', 'In'].map(setup.status)).toEqual(['approved', 'pending']);
    expect(setup.services.transfers.list({}).items).toMatchObject([{ sent_amount: 500, received_amount: null }]);
  });

  it('undo of a purchase undoes the refund Approve linked to it, and undo of the refund leaves the purchase', () => {
    const setup = approvalsSetup();
    refundOf(setup);
    setup.batch('SILPO', 'SILPO back');

    expect(setup.undo(['SILPO back'])).toMatchObject({ undone: 1, linked: 0 });
    expect(['SILPO', 'SILPO back'].map(setup.status)).toEqual(['approved', 'pending']);

    setup.approve('SILPO back');
    expect(setup.undo(['SILPO'])).toMatchObject({ undone: 2, linked: 1, records: [{ table: 'expenses', count: 2 }] });
    expect(['SILPO', 'SILPO back'].map(setup.status)).toEqual(['pending', 'pending']);
  });

  it('undo of an operation undoes its commission and its tax, and undo of the commission leaves the operation', () => {
    const setup = approvalsSetup();
    incomeOf(setup);
    setup.batch('Income', 'Fee', 'Tax');

    expect(setup.undo(['Fee'])).toMatchObject({ undone: 1, linked: 0 });
    expect(['Income', 'Fee', 'Tax'].map(setup.status)).toEqual(['approved', 'pending', 'approved']);

    setup.approve('Fee');
    expect(setup.undo(['Income'])).toMatchObject({ undone: 3, linked: 2 });
    expect(['Income', 'Fee', 'Tax'].map(setup.status)).toEqual(['pending', 'pending', 'pending']);
  });

  it('undo of a transfer undoes the commission Approve linked to it', () => {
    const setup = approvalsSetup();
    const usd = { original_currency: 'USD', date: '2026-03-07' };
    setup.file(setup.xtb, [
      {
        ...usd,
        bank_description: 'Out',
        original_amount: -1000,
        bank_commission_amount: 2,
        account_number: '33334444',
      },
      { ...usd, bank_description: 'Fee', original_amount: -2, account_number: '33334444' },
    ]);
    setup.file(setup.mono, [{ ...usd, bank_description: 'In', original_amount: 1000, account_number: '26205678' }]);
    setup.batch('Fee');

    expect(setup.undo(['In'])).toMatchObject({ undone: 3, linked: 2 });
    expect(['Out', 'Fee', 'In'].map(setup.status)).toEqual(['pending', 'pending', 'pending']);
  });

  it('a refund linked by hand to another purchase stays when its first purchase is undone', () => {
    const setup = approvalsSetup();
    refundOf(setup);
    setup.batch('SILPO', 'SILPO back');
    setup.spend({ bank_description: 'Other', original_amount: -60, date: '2026-03-01' });
    const other = byHand(setup, 'Other', 'expenses', { category_id: setup.groceries.id });
    const [refund] = setup.records('SILPO back');
    unwrap(setup.services.refunds.link('expenses', refund.id, other.id));

    expect(setup.undo(['SILPO'])).toMatchObject({ undone: 1, linked: 0 });
    expect(setup.status('SILPO back')).toBe('approved');
    expect(setup.services.expenses.get(refund.id)?.refund_of_id).toBe(other.id);
  });

  it('a refund made by hand stays, linked to nothing, when its purchase is undone', () => {
    const setup = approvalsSetup();
    refundOf(setup);
    setup.approve('SILPO');
    const [purchase] = setup.records('SILPO');
    const refund = byHand(setup, 'SILPO back', 'expenses', { category_id: setup.groceries.id });
    unwrap(setup.services.refunds.link('expenses', refund.id, purchase.id));

    expect(setup.undo(['SILPO'])).toMatchObject({ undone: 1, linked: 0 });
    expect(setup.status('SILPO back')).toBe('approved');
    expect(setup.services.expenses.get(refund.id)?.refund_of_id).toBeNull();
  });

  it('a selection with both a purchase and its refund counts each once', () => {
    const setup = approvalsSetup();
    refundOf(setup);
    setup.batch('SILPO', 'SILPO back');

    expect(setup.undo(['SILPO back', 'SILPO'])).toMatchObject({ undone: 2, linked: 0 });
  });
});
