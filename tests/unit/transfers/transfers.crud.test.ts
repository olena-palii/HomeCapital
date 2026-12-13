import { describe, it, expect } from 'vitest';
import { unwrap } from '../helpers';
import { addRate, addTransfer, issuesOf, received, sent, setup, sidesOf } from './helpers';

const NO_SIDE = 'A transfer needs at least one side';

describe('TransferService CRUD', () => {
  it('adds a transfer with both sides and gives it back with every value of each side, an FX for two currencies', () => {
    const { services, black, white } = setup();
    const created = addTransfer(services, {
      ...sent(black.id, { sent_amount: 250.5, sent_currency: 'eur', sent_description: 'rent' }),
      ...received(white.id, { received_date: '2026-03-12', received_amount: 6000, received_currency: 'CZK' }),
    });
    expect(addTransfer(services, { ...sent(black.id), ...received(white.id) }).type).toBe('transfer');
    expect(services.transfers.get(created.id)).toMatchObject({
      type: 'fx',
      origin: 'manual',
      date: '2026-03-10',
      from_account_id: black.id,
      sent_date: '2026-03-10',
      sent_amount: 250.5,
      sent_currency: 'EUR',
      sent_description: 'rent',
      to_account_id: white.id,
      received_date: '2026-03-12',
      received_amount: 6000,
      received_currency: 'CZK',
      received_description: null,
    });
  });

  it('a transfer with only one side is added; one with no side is rejected', () => {
    const { services, black } = setup();
    expect(addTransfer(services, sent(black.id))).toMatchObject({ to_account_id: null, received_amount: null });
    const incoming = addTransfer(services, received(black.id, { received_date: '2026-03-11' }));
    expect(incoming).toMatchObject({ from_account_id: null, sent_date: null, date: '2026-03-11' });
    const none = { ok: false, issues: [{ message: NO_SIDE }] };
    expect(services.transfers.create({})).toEqual(none);
    expect(services.transfers.create({ type: 'fx', from_account_id: null, sent_amount: null })).toEqual(none);
    expect(issuesOf(services.transfers.create(sent(9999)))).not.toBe('ok');
  });

  it('update changes the given fields only, adds a side, removes a side sent as none, and keeps the rules', () => {
    const { services, black, white } = setup();
    const transfer = addTransfer(services, sent(black.id, { sent_description: 'rent' }));
    const updated = unwrap(services.transfers.update(transfer.id, { sent_amount: 120, type: 'atm' }));
    expect(updated).toMatchObject({ ...sent(black.id), sent_amount: 120, type: 'atm', sent_description: 'rent' });
    unwrap(services.transfers.update(transfer.id, { type: 'transfer' }));
    const added = unwrap(services.transfers.update(transfer.id, received(white.id, { received_amount: 99 })));
    expect(added).toMatchObject({ sent_amount: 120, to_account_id: white.id, received_amount: 99 });
    expect(issuesOf(services.transfers.update(transfer.id, { received_date: '2026-03-01' }))).toEqual([
      ['received_date', 'Received date cannot be more than 1 day before the sent date'],
    ]);
    expect(issuesOf(services.transfers.update(transfer.id, { received_amount: null }))).toEqual([
      ['received_amount', 'Received amount is required'],
    ]);
    const removed = unwrap(
      services.transfers.update(transfer.id, {
        to_account_id: null,
        received_date: null,
        received_amount: null,
        received_currency: null,
        received_description: null,
      }),
    );
    expect(removed).toMatchObject({ incoming_id: null, to_account_id: null, received_amount: null, sent_amount: 120 });
    expect(unwrap(services.transfers.update(transfer.id, { sent_description: '' })).sent_description).toBeNull();
    const all = { from_account_id: null, sent_date: null, sent_amount: null, sent_currency: null };
    expect(services.transfers.update(transfer.id, all)).toEqual({ ok: false, issues: [{ message: NO_SIDE }] });
    expect(services.transfers.get(transfer.id)?.from_account_id).toBe(black.id);
  });

  it('each side is kept converted into each default currency by its own date, amount, and currency', () => {
    const { services, black, white } = setup();
    addRate(services, '2026-03-10', 'USD', 'EUR', 0.5);
    addRate(services, '2026-03-12', 'CZK', 'EUR', 0.04);
    const transfer = addTransfer(services, {
      ...sent(black.id, { sent_currency: 'USD' }),
      ...received(white.id, { received_date: '2026-03-12', received_amount: 1000, received_currency: 'CZK' }),
    });
    const row = () => services.transfers.list({ currency: 'EUR' }).items.find((item) => item.id === transfer.id);
    expect(row()).toMatchObject({
      currency: 'EUR',
      sent_converted: 50,
      sent_rate_match: 'exact',
      received_converted: 40,
      received_rate_match: 'exact',
    });
    unwrap(services.transfers.update(transfer.id, { sent_amount: 200, received_currency: 'EUR' }));
    expect(row()).toMatchObject({ sent_converted: 100, received_converted: 1000 });
  });

  it('delete and batch delete remove transfers with their sides', () => {
    const { services, black, white } = setup();
    const first = addTransfer(services, sent(black.id));
    const second = addTransfer(services, received(white.id));
    const third = addTransfer(services, { ...sent(black.id), ...received(white.id) });
    unwrap(services.transfers.delete(first.id));
    expect(unwrap(services.transfers.batchDelete([second.id, third.id])).deleted).toBe(2);
    expect(services.transfers.list().total).toBe(0);
    expect(services.transfers.originalCurrencies()).toEqual([]);
    // Nothing points at the accounts any more.
    expect(unwrap(services.accounts.delete(black.id)).deleted).toBe(1);
  });

  it('bulk update changes the type and the accounts of every transfer it can and counts those it kept', () => {
    const { services, black, white, wallet } = setup();
    const out = addTransfer(services, sent(black.id));
    const incoming = addTransfer(services, received(white.id));
    const both = addTransfer(services, { ...sent(black.id), ...received(white.id) });
    const ids = [out.id, incoming.id, both.id];
    // An FX is between two currencies: the transfer with both sides in one is kept as it was.
    expect(unwrap(services.transfers.batchUpdate(ids, { type: 'fx' }))).toEqual({ updated: 2, rejected: 1 });
    expect(services.transfers.get(both.id)?.type).toBe('transfer');
    // The incoming transfer has no outgoing side; the transfer to White would get White on both sides.
    expect(unwrap(services.transfers.batchUpdate(ids, { from_account_id: white.id }))).toEqual({
      updated: 1,
      rejected: 2,
    });
    expect(services.transfers.get(out.id)).toMatchObject({ from_account_id: white.id, type: 'fx' });
    expect(services.transfers.get(both.id)?.from_account_id).toBe(black.id);
    // An ATM transfer of two bank accounts is kept as it was.
    expect(unwrap(services.transfers.batchUpdate(ids, { type: 'atm' }))).toEqual({ updated: 2, rejected: 1 });
    expect(unwrap(services.transfers.batchUpdate([both.id], { type: 'atm', to_account_id: wallet.id }))).toEqual({
      updated: 1,
      rejected: 0,
    });
    for (const patch of [{ sent_amount: 5 }, { received_date: '2026-03-11' }, { sent_description: 'x' }]) {
      expect(issuesOf(services.transfers.batchUpdate(ids, patch))).not.toBe('ok');
    }
    expect(unwrap(services.transfers.batchValues([out.id, incoming.id]))).toEqual({
      type: 'atm',
      from_account_id: null,
      to_account_id: null,
    });
    expect(sidesOf(services.transfers.get(incoming.id))).toMatchObject(received(white.id));
  });
});
