import { describe, it, expect } from 'vitest';
import { unwrap } from '../helpers';
import { addAccount, addBalance, addBank, newServices } from './helpers';

const IN_USE = 'Accounts with related records cannot be deleted.';

/** Services with the Monobank account Black, which has balances in USD and EUR, and the empty account White. */
function setup() {
  const services = newServices();
  const mono = addBank(services, 'Monobank');
  const black = addAccount(services, { institution_id: mono.id, name: 'Black' });
  const white = addAccount(services, { institution_id: mono.id, name: 'White' });
  const usd = addBalance(services, { account_id: black.id, original_currency: 'USD' });
  const eur = addBalance(services, { account_id: black.id, original_currency: 'EUR' });
  return { services, black, white, usd, eur };
}

describe('AccountService with related balances', () => {
  it('an account with balances in other currencies cannot take one currency, and can take the currency of all its balances', () => {
    const { services, black, white, eur } = setup();
    const kept = {
      ok: false,
      issues: [{ field: 'currency', message: 'Account has records in other currencies' }],
    };
    expect(services.accounts.update(black.id, { currency: 'USD' })).toEqual(kept);
    expect(services.accounts.batchUpdate([white.id, black.id], { currency: 'USD' })).toEqual(kept);
    expect(services.accounts.get(white.id)?.currency).toBeNull();

    unwrap(services.accounts.update(black.id, { type: 'card' }));
    expect(services.accounts.update(black.id, { currency: 'USD' })).toEqual({
      ok: false,
      issues: [{ field: 'currency', message: 'Card has records in other currencies' }],
    });

    unwrap(services.balances.delete(eur.id));
    expect(unwrap(services.accounts.update(black.id, { currency: 'USD' })).currency).toBe('USD');
    expect(unwrap(services.accounts.update(white.id, { currency: 'UAH' })).currency).toBe('UAH');
  });

  it('an account with balances is kept by delete and batch delete, and the message names balances', () => {
    const { services, black, white } = setup();
    expect(services.accounts.delete(black.id)).toEqual({ ok: false, issues: [{ message: IN_USE }] });
    const res = unwrap(services.accounts.batchDelete([black.id, white.id]));
    expect(res.deleted).toBe(1);
    // A kept account comes with its institution, so the page can name it: "Monobank - Black".
    expect(res.errors.map((e) => [e.row.institution_name, e.row.name, e.message])).toEqual([
      ['Monobank', 'Black', IN_USE],
    ]);
    expect(services.accounts.get(black.id)).not.toBeNull();
  });

  it('the relations of an account are its balances of every year with their original currencies, and nothing without balances', () => {
    const { services, black, white } = setup();
    addBalance(services, { account_id: black.id, original_currency: 'EUR', date: '2024-01-05' });
    expect(services.accounts.relations(black.id)).toEqual([
      { table: 'balances', count: 3, currencies: ['EUR', 'USD'] },
    ]);
    expect(services.accounts.relations(white.id)).toEqual([]);
    expect(services.accounts.relations(9999)).toEqual([]);
  });

  it('an account with a transfer on either side is kept on delete and lists its transfers among its relations', () => {
    const services = newServices();
    const mono = addBank(services, 'Monobank');
    const [black, white, gold] = ['Black', 'White', 'Gold'].map((name) =>
      addAccount(services, { institution_id: mono.id, name }),
    );
    const sent = (id: number, values: object = {}) => ({
      ...{ from_account_id: id, sent_date: '2026-03-10', sent_amount: 10, sent_currency: 'EUR' },
      ...values,
    });
    const received = (id: number, values: object = {}) => ({
      ...{ to_account_id: id, received_date: '2026-03-10', received_amount: 10, received_currency: 'EUR' },
      ...values,
    });
    const transfer = (input: Record<string, unknown>) => unwrap(services.transfers.create(input));
    transfer({ ...sent(black.id), ...received(white.id) });
    transfer(sent(white.id, { sent_currency: 'USD', sent_date: '2024-01-05' }));
    // An account on both sides of a transfer has one transfer.
    transfer({ ...sent(white.id), ...received(white.id, { received_currency: 'CZK', received_amount: 250 }) });
    expect(services.accounts.relations(black.id)).toEqual([{ table: 'transfers', count: 1, currencies: ['EUR'] }]);
    expect(services.accounts.relations(white.id)).toEqual([
      { table: 'transfers', count: 3, currencies: ['CZK', 'EUR', 'USD'] },
    ]);
    expect(services.accounts.relations(gold.id)).toEqual([]);
    // An account keeps no single currency its transfers are not in.
    const kept = { ok: false, issues: [{ field: 'currency', message: 'Account has records in other currencies' }] };
    expect(services.accounts.update(black.id, { currency: 'USD' })).toEqual(kept);
    expect(services.accounts.batchUpdate([gold.id, white.id], { currency: 'EUR' })).toEqual(kept);
    expect(unwrap(services.accounts.update(black.id, { currency: 'EUR' })).currency).toBe('EUR');
    for (const account of [black, white])
      expect(services.accounts.delete(account.id)).toEqual({ ok: false, issues: [{ message: IN_USE }] });
    const result = unwrap(services.accounts.batchDelete([black.id, white.id, gold.id]));
    expect([result.deleted, result.failed]).toEqual([1, 2]);
  });
});
