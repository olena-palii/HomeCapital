import { describe, it, expect } from 'vitest';
import { unwrap } from '../helpers';
import { addAccount, addBank, newServices } from './helpers';
import type { Services } from './helpers';

/** Creates a crypto exchange of this name. */
function addExchange(services: Services, name = 'Binance') {
  return unwrap(services.institutions.create({ name, kind: 'exchange' }));
}

describe('AccountService: crypto accounts', () => {
  it('adds a crypto account on a crypto exchange, without a currency', () => {
    const services = newServices();
    const binance = addExchange(services);
    const spot = addAccount(services, { institution_id: binance.id, name: 'Spot', type: 'crypto' });
    expect(spot).toMatchObject({ institution_id: binance.id, name: 'Spot', type: 'crypto', currency: null });
  });

  it.each([
    ['a bank', (services: Services) => addBank(services, 'Monobank').id],
    [
      'a broker',
      (services: Services) => unwrap(services.institutions.create({ name: 'XTB', code: 'XTB', kind: 'broker' })).id,
    ],
  ])('rejects a crypto account on %s', (_, institutionOf) => {
    const services = newServices();
    expect(services.accounts.create({ institution_id: institutionOf(services), name: 'Spot', type: 'crypto' })).toEqual(
      {
        ok: false,
        issues: [{ field: 'type', message: 'A crypto account needs a crypto exchange' }],
      },
    );
  });

  it('rejects a crypto account with a currency', () => {
    const services = newServices();
    const binance = addExchange(services);
    expect(
      services.accounts.create({ institution_id: binance.id, name: 'Spot', type: 'crypto', currency: 'EUR' }),
    ).toEqual({
      ok: false,
      issues: [{ field: 'currency', message: 'A crypto account is multi-currency' }],
    });
    const spot = addAccount(services, { institution_id: binance.id, name: 'Spot', type: 'crypto' });
    expect(services.accounts.update(spot.id, { currency: 'EUR' })).toEqual({
      ok: false,
      issues: [{ field: 'currency', message: 'A crypto account is multi-currency' }],
    });
  });

  it('rejects moving a crypto account to an institution that is not a crypto exchange', () => {
    const services = newServices();
    const binance = addExchange(services);
    const mono = addBank(services, 'Monobank');
    const spot = addAccount(services, { institution_id: binance.id, name: 'Spot', type: 'crypto' });
    expect(services.accounts.update(spot.id, { institution_id: mono.id })).toEqual({
      ok: false,
      issues: [{ field: 'type', message: 'A crypto account needs a crypto exchange' }],
    });
    expect(services.accounts.batchUpdate([spot.id], { institution_id: mono.id })).toEqual({
      ok: false,
      issues: [{ field: 'type', message: 'A crypto account needs a crypto exchange' }],
    });
  });

  it('a crypto exchange has accounts and cards with a currency, as a bank has, and several crypto accounts', () => {
    const services = newServices();
    const binance = addExchange(services);
    const euro = addAccount(services, { institution_id: binance.id, name: 'Euro', currency: 'EUR' });
    const card = addAccount(services, { institution_id: binance.id, name: 'Card', type: 'card', last_four: '1234' });
    addAccount(services, { institution_id: binance.id, name: 'Spot', type: 'crypto' });
    addAccount(services, { institution_id: binance.id, name: 'Earn', type: 'crypto' });
    expect(euro).toMatchObject({ type: 'account', currency: 'EUR' });
    expect(card).toMatchObject({ type: 'card', last_four: '1234', currency: null });
    const types = services.accounts.list({ institution_id: [binance.id] }).items.map((a) => `${a.name}:${a.type}`);
    expect(types.sort()).toEqual(['Card:card', 'Earn:crypto', 'Euro:account', 'Spot:crypto']);
  });
});

describe('AccountService: an account with transfers stays a crypto account, or stays an account of money', () => {
  /** Binance with the account Euro, the crypto account Spot, a purchase between them, and USDT. */
  function traded() {
    const services = newServices();
    unwrap(services.cryptoCurrencies.create({ code: 'USDT', name: 'Tether' }));
    const binance = addExchange(services);
    const euro = addAccount(services, { institution_id: binance.id, name: 'Euro' });
    const spot = addAccount(services, { institution_id: binance.id, name: 'Spot', type: 'crypto' });
    const side = { sent_date: '2026-03-10', sent_amount: 90, sent_currency: 'EUR' };
    const other = { received_date: '2026-03-10', received_amount: 100, received_currency: 'USDT' };
    unwrap(
      services.transfers.create({
        type: 'crypto',
        from_account_id: euro.id,
        ...side,
        to_account_id: spot.id,
        ...other,
      }),
    );
    return { services, binance, euro, spot };
  }

  it('a crypto account with transfers does not become an account or a card', () => {
    const { services, spot } = traded();
    const kept = { ok: false, issues: [{ field: 'type', message: 'Binance - Spot has transfers' }] };
    expect(services.accounts.update(spot.id, { type: 'account' })).toEqual(kept);
    expect(services.accounts.batchUpdate([spot.id], { type: 'card' })).toEqual(kept);
    expect(unwrap(services.accounts.update(spot.id, { name: 'Trading', type: 'crypto' }))).toMatchObject({
      name: 'Trading',
      type: 'crypto',
    });
  });

  it('an account of money with transfers does not become a crypto account, and can become a card', () => {
    const { services, euro } = traded();
    expect(services.accounts.update(euro.id, { type: 'crypto' })).toEqual({
      ok: false,
      issues: [{ field: 'type', message: 'Binance - Euro has transfers' }],
    });
    expect(unwrap(services.accounts.update(euro.id, { type: 'card' })).type).toBe('card');
  });

  it('an account without transfers changes its type either way', () => {
    const { services, binance } = traded();
    const earn = addAccount(services, { institution_id: binance.id, name: 'Earn', type: 'crypto' });
    expect(unwrap(services.accounts.update(earn.id, { type: 'account' })).type).toBe('account');
    expect(unwrap(services.accounts.update(earn.id, { type: 'crypto' })).type).toBe('crypto');
  });
});
