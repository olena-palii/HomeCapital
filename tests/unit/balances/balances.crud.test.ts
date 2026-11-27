import { describe, it, expect } from 'vitest';
import { unwrap } from '../helpers';
import { addAccount, addBalance, addBank, newBalanceServices } from './helpers';

const base = { date: '2026-03-10', original_amount: 10, original_currency: 'EUR' };

describe('BalanceService account', () => {
  it('a balance needs an account and is listed with its institution and account, with a currency chosen and without one', () => {
    const services = newBalanceServices();
    const mono = addBank(services, 'Monobank');
    const black = addAccount(services, {
      institution_id: mono.id,
      name: 'Black',
      type: 'card',
      last_four: '1234',
      status: 'closed',
    });
    expect(services.balances.create(base)).toMatchObject({ ok: false, issues: [{ field: 'account_id' }] });
    unwrap(services.balances.create({ ...base, account_id: black.id }));
    for (const currency of [undefined, 'EUR'])
      expect(services.balances.list({ currency }).items[0]).toMatchObject({
        account_id: black.id,
        account: 'Monobank - Black •• 1234',
        institution_id: mono.id,
        institution_name: 'Monobank',
        institution_kind: 'bank',
        account_name: 'Black',
        account_type: 'card',
        last_four: '1234',
        account_currency: null,
        account_status: 'closed',
      });
  });

  it('a balance of an account with a currency must be in that currency; a multi-currency account takes any', () => {
    const services = newBalanceServices();
    const mono = addBank(services, 'Monobank');
    const uah = addAccount(services, { institution_id: mono.id, name: 'Black', currency: 'UAH' });
    const multi = addAccount(services, { institution_id: mono.id, name: 'White' });
    const wrong = {
      ok: false,
      issues: [{ field: 'original_currency', message: 'UAH Account is selected' }],
    };
    expect(services.balances.create({ ...base, account_id: uah.id })).toEqual(wrong);
    const inUah = addBalance(services, { account_id: uah.id, original_currency: 'UAH' });
    const inMulti = addBalance(services, { account_id: multi.id, original_currency: 'USD' });
    addBalance(services, { account_id: multi.id });

    // An edit names the currency to set under the account as well.
    const set = { field: 'account_id', message: 'UAH Original Currency must be set' };
    const both = { ok: false, issues: [set, ...wrong.issues] };
    expect(services.balances.update(inUah.id, { original_currency: 'EUR' })).toEqual(both);
    expect(services.balances.update(inMulti.id, { account_id: uah.id })).toEqual(both);
    expect(
      unwrap(services.balances.update(inMulti.id, { account_id: uah.id, original_currency: 'UAH' })),
    ).toMatchObject({ account_id: uah.id, original_currency: 'UAH' });
    expect(unwrap(services.balances.batchUpdate([inUah.id], { account_id: multi.id })).updated).toBe(1);
  });

  it('a batch update to an account with a currency sets Original Currency to that currency as well', () => {
    const services = newBalanceServices();
    const mono = addBank(services, 'Monobank');
    const uah = addAccount(services, { institution_id: mono.id, name: 'Black', currency: 'UAH' });
    const multi = addAccount(services, { institution_id: mono.id, name: 'White' });
    const inUah = addBalance(services, { account_id: uah.id, original_currency: 'UAH' });
    const inMulti = addBalance(services, { account_id: multi.id, original_currency: 'USD' });
    const set = { field: 'account_id', message: 'UAH Original Currency must be set' };
    const wrong = { field: 'original_currency', message: 'UAH Account is selected' };

    // Without the currency, even when every balance is in it already.
    expect(services.balances.batchUpdate([inUah.id], { account_id: uah.id })).toEqual({ ok: false, issues: [set] });
    expect(services.balances.batchUpdate([inMulti.id], { account_id: uah.id })).toEqual({ ok: false, issues: [set] });
    expect(services.balances.batchUpdate([inMulti.id], { account_id: uah.id, original_currency: 'EUR' })).toEqual({
      ok: false,
      issues: [set, wrong],
    });
    // The currency alone is checked against the account of every balance.
    expect(services.balances.batchUpdate([inUah.id, inMulti.id], { original_currency: 'EUR' })).toEqual({
      ok: false,
      issues: [wrong],
    });

    unwrap(services.balances.batchUpdate([inUah.id, inMulti.id], { account_id: uah.id, original_currency: 'uah' }));
    expect(services.balances.get(inMulti.id)).toMatchObject({ account_id: uah.id, original_currency: 'UAH' });
  });

  it('batchValues answers the account the selected balances share by its id, and null when they differ', () => {
    const services = newBalanceServices();
    const mono = addBank(services, 'Monobank');
    const black = addAccount(services, { institution_id: mono.id, name: 'Black' });
    const white = addAccount(services, { institution_id: mono.id, name: 'White' });
    const first = addBalance(services, { account_id: black.id });
    const second = addBalance(services, { account_id: black.id, original_currency: 'USD', description: 'Cash' });
    const third = addBalance(services, { account_id: white.id });

    expect(unwrap(services.balances.batchValues([first.id, second.id]))).toEqual({
      date: '2026-03-10',
      account_id: black.id,
      original_currency: null,
      description: null,
    });
    expect(unwrap(services.balances.batchValues([first.id, third.id]))).toMatchObject({
      account_id: null,
      original_currency: 'EUR',
    });
  });

  it('the institution, account type, and account filters limit balances to the accounts they match', () => {
    const services = newBalanceServices();
    const mono = addBank(services, 'Monobank');
    const privat = addBank(services, 'Privatbank');
    const card = addAccount(services, { institution_id: mono.id, name: 'Black', type: 'card' });
    const account = addAccount(services, { institution_id: mono.id, name: 'Savings' });
    const other = addAccount(services, { institution_id: privat.id, name: 'Gold', type: 'card' });
    const [inCard, inAccount, inOther] = [card, account, other].map((a) => addBalance(services, { account_id: a.id }));
    for (const currency of [undefined, 'EUR']) {
      const ids = (filter: object) =>
        services.balances.list({ ...filter, currency, sortBy: 'id' }).items.map((row) => row.id);
      expect(ids({ institution_id: [mono.id] })).toEqual([inCard.id, inAccount.id]);
      expect(ids({ account_type: ['card'] })).toEqual([inCard.id, inOther.id]);
      expect(ids({ institution_id: [mono.id], account_type: ['card'] })).toEqual([inCard.id]);
      expect(ids({ account_id: [account.id, other.id] })).toEqual([inAccount.id, inOther.id]);
      expect(ids({ institution_id: [privat.id], account_type: ['account'] })).toEqual([]);
    }
  });

  it('the options of institution and account are the institutions and accounts of every balance', () => {
    const services = newBalanceServices();
    const mono = addBank(services, 'Monobank');
    addBank(services, 'Privatbank');
    const black = addAccount(services, { institution_id: mono.id, name: 'Black' });
    addAccount(services, { institution_id: mono.id, name: 'Unused' });
    const wallet = addAccount(services);
    addBalance(services, { account_id: black.id });
    addBalance(services, { account_id: black.id, date: '2025-03-10' });
    addBalance(services, { account_id: wallet.id });
    expect(services.balances.options('account_id').sort()).toEqual([String(black.id), String(wallet.id)].sort());
    expect(services.balances.options('institution_id').sort()).toEqual(['0', String(mono.id)].sort());
  });

  it('search finds a balance by the name of its institution, the name of its account, and its last four digits, with a currency chosen and without one', () => {
    const services = newBalanceServices();
    const mono = addBank(services, 'Monobank');
    const black = addAccount(services, { institution_id: mono.id, name: 'Black', last_four: '4321' });
    const inMono = addBalance(services, { account_id: black.id });
    addBalance(services);
    for (const currency of [undefined, 'EUR']) {
      const found = (term: string) => services.balances.list({ search: term, currency }).items.map((row) => row.id);
      expect(found('mono')).toEqual([inMono.id]);
      expect(found('blac')).toEqual([inMono.id]);
      expect(found('4321')).toEqual([inMono.id]);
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

describe('BalanceService sorting by account', () => {
  it('orders balances by institution name, then account name, then last four digits, with a currency chosen and without one', () => {
    const services = newBalanceServices();
    // Added in an order that is not the order of the names.
    const revolut = addBank(services, 'Revolut');
    const alfa = addBank(services, 'alfa');
    const accounts = [
      addAccount(services, { institution_id: revolut.id, name: 'Main' }),
      addAccount(services, { name: 'Wallet' }),
      addAccount(services, { institution_id: alfa.id, name: 'Card', last_four: '9000' }),
      addAccount(services, { institution_id: alfa.id, name: 'Card', last_four: '1000' }),
      addAccount(services, { institution_id: alfa.id, name: 'Black' }),
    ];
    const [inRevolut, inCash, card9, card1, black] = accounts.map((a) => addBalance(services, { account_id: a.id }));
    const order = [black.id, card1.id, card9.id, inCash.id, inRevolut.id];
    for (const currency of [undefined, 'EUR']) {
      const sorted = (sortOrder: 'asc' | 'desc') =>
        services.balances.list({ sortBy: 'account_id', sortOrder, currency }).items.map((row) => row.id);
      expect(sorted('asc')).toEqual(order);
      expect(sorted('desc')).toEqual([...order].reverse());
    }
  });
});

describe('BalanceService: crypto accounts', () => {
  const NONE = { ok: false, issues: [{ field: 'account_id', message: 'Balances are not kept for crypto accounts' }] };

  /** Binance with the account Euro, which has a balance, and the crypto account Spot. */
  function withCrypto() {
    const services = newBalanceServices();
    const binance = unwrap(services.institutions.create({ name: 'Binance', kind: 'exchange' }));
    const euro = addAccount(services, { institution_id: binance.id, name: 'Euro' });
    const spot = addAccount(services, { institution_id: binance.id, name: 'Spot', type: 'crypto' });
    const balance = addBalance(services, { account_id: euro.id });
    return { services, spot, balance };
  }

  it('a balance is not added on a crypto account, moved to one, or imported on one', () => {
    const { services, spot, balance } = withCrypto();
    const input = { date: '2026-03-10', original_amount: 10, original_currency: 'EUR', account_id: spot.id };
    expect(services.balances.create(input)).toEqual(NONE);
    expect(services.balances.update(balance.id, { account_id: spot.id })).toEqual(NONE);
    expect(services.balances.batchUpdate([balance.id], { account_id: spot.id })).toEqual(NONE);
    const result = services.balances.import([
      ['date', 'institution', 'account', 'original_amount', 'original_currency'],
      ['2026-03-11', 'Binance', 'Spot', '5', 'EUR'],
      ['2026-03-11', 'Binance', 'Euro', '5', 'EUR'],
    ]);
    expect([result.imported, result.failed]).toEqual([1, 1]);
    expect(result.failedRows[1][result.failedRows[1].length - 1]).toBe('Balances are not kept for crypto accounts');
  });
});
