import { describe, it, expect } from 'vitest';
import { CASH_INSTITUTION_ID } from '@services';
import { unwrap } from '../helpers';
import { addBalance, addBank, newBalanceServices } from './helpers';

const base = { date: '2026-03-10', original_amount: 10, original_currency: 'EUR' };

describe('BalanceService institution', () => {
  it('a balance without an institution is in Cash', () => {
    const services = newBalanceServices();
    const mono = addBank(services, 'Monobank');
    expect(addBalance(services).institution_id).toBe(CASH_INSTITUTION_ID);
    expect(addBalance(services, { institution_id: mono.id }).institution_id).toBe(mono.id);
  });

  it('search finds a balance by the name of its institution or by its last four digits, with a currency chosen and without one', () => {
    const services = newBalanceServices();
    const mono = addBank(services, 'Monobank');
    const inMono = addBalance(services, { institution_id: mono.id });
    const card = addBalance(services, { last_four: '4321' });
    addBalance(services);
    for (const currency of [undefined, 'EUR']) {
      const found = (term: string) => services.balances.list({ search: term, currency }).items.map((row) => row.id);
      expect(found('mono')).toEqual([inMono.id]);
      expect(found('4321')).toEqual([card.id]);
      expect(found('nothing')).toEqual([]);
    }
  });

  it('a selection by search and filter updates and deletes only the balances the list shows', () => {
    const services = newBalanceServices();
    const mono = addBank(services, 'Monobank');
    const eur = addBalance(services, { institution_id: mono.id });
    const usd = addBalance(services, { institution_id: mono.id, original_currency: 'USD' });
    const cash = addBalance(services);
    const selection = { search: 'mono', original_currency: ['EUR'] };

    expect(unwrap(services.balances.batchUpdate(selection, { description: 'found' })).updated).toBe(1);
    expect(services.balances.get(eur.id)?.description).toBe('found');
    expect(unwrap(services.balances.batchDelete(selection)).deleted).toBe(1);
    expect(
      services.balances
        .list()
        .items.map((row) => row.id)
        .sort(),
    ).toEqual([usd.id, cash.id].sort());
  });
});

describe('BalanceService sorting by institution', () => {
  it('orders balances by institution name, Cash by its name, with a currency chosen and without one', () => {
    const services = newBalanceServices();
    // Added in an order that is not the order of the names.
    const revolut = addBank(services, 'Revolut');
    const alfa = addBank(services, 'alfa');
    const inRevolut = addBalance(services, { institution_id: revolut.id });
    const inCash = addBalance(services);
    const inAlfa = addBalance(services, { institution_id: alfa.id });
    for (const currency of [undefined, 'EUR']) {
      const sorted = (sortOrder: 'asc' | 'desc') =>
        services.balances.list({ sortBy: 'institution_id', sortOrder, currency }).items.map((row) => row.id);
      expect(sorted('asc')).toEqual([inAlfa.id, inCash.id, inRevolut.id]);
      expect(sorted('desc')).toEqual([inRevolut.id, inCash.id, inAlfa.id]);
    }
  });
});

describe('BalanceService account type and last four', () => {
  it('last four accepts 4 digits only; account type is account or card', () => {
    const services = newBalanceServices();
    const card = addBalance(services, { account_type: 'card', last_four: '1234' });
    expect([card.account_type, card.last_four]).toEqual(['card', '1234']);
    expect(addBalance(services)).toMatchObject({ account_type: null, last_four: null });
    for (const last_four of ['123', '12345', '12a4'])
      expect(services.balances.create({ ...base, last_four })).toEqual({
        ok: false,
        issues: [{ field: 'last_four', message: 'Last four digits must be 4 digits' }],
      });
    expect(unwrap(services.balances.create({ ...base, account_type: 'account' })).account_type).toBe('account');
    expect(services.balances.create({ ...base, account_type: 'wallet' })).toMatchObject({
      ok: false,
      issues: [{ field: 'account_type' }],
    });
  });
});
