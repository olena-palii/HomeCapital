import { describe, it, expect } from 'vitest';
import { accountsSetup, unwrap } from './helpers';

describe('batch update of the account of records', () => {
  it('sets an account on the selected records and an empty value clears it; a crypto account changes nothing', () => {
    const { services, expense, account } = accountsSetup();
    const main = account();
    const [a, b] = [expense(), expense()];
    expect(unwrap(services.expenses.batchUpdate([a.id, b.id], { account_id: main.id }))).toEqual({ updated: 2 });
    expect(services.expenses.get(a.id)?.account_id).toBe(main.id);
    const binance = unwrap(services.institutions.create({ name: 'Binance', kind: 'exchange' }));
    const spot = account({ institution_id: binance.id, name: 'Spot', type: 'crypto' });
    expect(services.expenses.batchUpdate([a.id, b.id], { account_id: spot.id })).toEqual({
      ok: false,
      issues: [{ field: 'account_id', message: 'Expenses are not kept for crypto accounts' }],
    });
    expect(services.expenses.get(a.id)?.account_id).toBe(main.id);
    expect(unwrap(services.expenses.batchUpdate([a.id, b.id], { account_id: null }))).toEqual({ updated: 2 });
    expect(services.expenses.get(b.id)?.account_id).toBeNull();
  });

  it('an account with a currency skips the records in other currencies and changes no currency', () => {
    const { services, expense, account } = accountsSetup();
    const wallet = account({ currency: 'UAH' });
    const rows = [
      expense({ original_amount: 250, original_currency: 'UAH' }),
      expense({ original_amount: 85, original_currency: 'UAH' }),
      expense({ original_amount: 20, original_currency: 'EUR' }),
    ];
    const ids = rows.map((row) => row.id);
    expect(unwrap(services.expenses.batchUpdate(ids, { account_id: wallet.id }))).toEqual({
      updated: 2,
      otherCurrency: 1,
    });
    expect(ids.map((id) => services.expenses.get(id)).map((row) => [row?.account_id, row?.original_currency])).toEqual([
      [wallet.id, 'UAH'],
      [wallet.id, 'UAH'],
      [null, 'EUR'],
    ]);
  });

  it('a currency skips the records whose account has another one; with the account every record is changed', () => {
    const { services, expense, account } = accountsSetup();
    const uah = account({ currency: 'UAH' });
    const eur = account({ currency: 'EUR' });
    const onUah = expense({ account_id: uah.id, original_currency: 'UAH' });
    const free = expense({ original_currency: 'UAH' });
    expect(unwrap(services.expenses.batchUpdate([onUah.id, free.id], { original_currency: 'EUR' }))).toEqual({
      updated: 1,
      otherCurrency: 1,
    });
    expect(services.expenses.get(onUah.id)).toMatchObject({ account_id: uah.id, original_currency: 'UAH' });
    expect(services.expenses.get(free.id)).toMatchObject({ original_currency: 'EUR' });
    expect(
      unwrap(services.expenses.batchUpdate([onUah.id, free.id], { account_id: eur.id, original_currency: 'EUR' })),
    ).toEqual({ updated: 2 });
    expect(services.expenses.get(onUah.id)).toMatchObject({ account_id: eur.id, original_currency: 'EUR' });
  });
});
