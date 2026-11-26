import { describe, it, expect } from 'vitest';
import type { AccountCriteria } from '@services';
import { unwrap } from '../helpers';
import { addAccount, addBank, newServices } from './helpers';
import type { Services } from './helpers';

/** The id of the account the criteria name, or the message of the issue. */
const found = (services: Services, criteria: AccountCriteria, role?: string) => {
  const result = services.accounts.lookup(criteria, role);
  return result.ok ? result.data.id : result.issues.map((issue) => issue.message).join('; ');
};

describe('AccountService.lookup', () => {
  it('finds the account of an institution and name with exactly the given last four digits, or without digits', () => {
    const services = newServices();
    const mono = addBank(services, 'Monobank');
    const privat = addBank(services, 'Privatbank');
    const card = addAccount(services, { institution_id: mono.id, name: 'Black', type: 'card', last_four: '1234' });
    const plain = addAccount(services, { institution_id: mono.id, name: 'Black' });
    const other = addAccount(services, { institution_id: privat.id, name: 'Black', last_four: '1234' });
    expect(found(services, { institution: 'Monobank', name: 'Black', last_four: '1234' })).toBe(card.id);
    expect(found(services, { institution: 'Monobank', name: 'Black' })).toBe(plain.id);
    expect(found(services, { institution: 'Monobank', name: 'Black', last_four: '' })).toBe(plain.id);
    expect(found(services, { institution: 'Privatbank', name: 'Black', last_four: '1234' })).toBe(other.id);
  });

  it('criteria without any part are rejected with Account is required', () => {
    const services = newServices();
    addAccount(services);
    expect(found(services, {})).toBe('Account is required');
    expect(found(services, { institution: ' ', type: '', name: null, last_four: '  ' })).toBe('Account is required');
    expect(services.accounts.lookup({})).toEqual({
      ok: false,
      issues: [{ field: 'account_id', message: 'Account is required' }],
    });
  });

  it('finds the only account that matches every given part', () => {
    const services = newServices();
    const mono = addBank(services, 'Monobank');
    const revolut = addBank(services, 'Revolut');
    const black = addAccount(services, { institution_id: mono.id, name: 'Black', type: 'card', last_four: '1234' });
    const savings = addAccount(services, { institution_id: mono.id, name: 'Savings' });
    const main = addAccount(services, { institution_id: revolut.id, name: 'Main', last_four: '7777' });
    expect(found(services, { name: 'Savings' })).toBe(savings.id);
    expect(found(services, { institution: 'Revolut' })).toBe(main.id);
    expect(found(services, { last_four: '1234' })).toBe(black.id);
    expect(found(services, { institution: 'Monobank', type: 'Card' })).toBe(black.id);
    expect(found(services, { institution: 'Monobank', name: 'Black' })).toBe(black.id);
  });

  it('of several matching accounts it gives the only active one', () => {
    const services = newServices();
    const mono = addBank(services, 'Monobank');
    const card = { institution_id: mono.id, name: 'Black', type: 'card' };
    addAccount(services, { ...card, last_four: '1234', status: 'closed' });
    const active = addAccount(services, { ...card, last_four: '7777' });
    addAccount(services, { ...card, last_four: '9999', status: 'closed' });
    expect(found(services, { institution: 'Monobank', name: 'Black' })).toBe(active.id);
    expect(found(services, { name: 'Black' })).toBe(active.id);
  });

  it('compares ignoring case and spaces, takes a broker by its code, and reads the end of a full number', () => {
    const services = newServices();
    const xtb = unwrap(services.institutions.create({ name: 'XTB Broker', code: 'XTB', kind: 'broker' }));
    const named = unwrap(services.institutions.create({ name: 'IBKR', kind: 'bank' }));
    unwrap(services.institutions.create({ name: 'Interactive Brokers', code: 'IBKR', kind: 'broker' }));
    const inXtb = addAccount(services, { institution_id: xtb.id, name: 'Main', type: 'card', last_four: '2234' });
    const inNamed = addAccount(services, { institution_id: named.id, name: 'Main', last_four: '6001' });
    expect(found(services, { institution: ' xtb ', name: ' main ', type: ' CARD ', last_four: '2234' })).toBe(inXtb.id);
    expect(found(services, { institution: 'xtb broker' })).toBe(inXtb.id);
    expect(found(services, { institution: 'ibkr' })).toBe(inNamed.id);
    expect(found(services, { last_four: '5375 4141 0000 2234' })).toBe(inXtb.id);
    expect(found(services, { last_four: 'UA213223130000026007233566001' })).toBe(inNamed.id);
  });

  it('does not read last four digits for an account of Cash', () => {
    const services = newServices();
    const wallet = addAccount(services, { name: 'Wallet' });
    expect(found(services, { institution: 'Cash', name: 'wallet', last_four: '1234' })).toBe(wallet.id);
    expect(found(services, { name: 'Wallet', last_four: '1234' })).toBe(
      "Couldn't find the account by name=Wallet, last 4 digits=1234",
    );
  });

  it('no match is rejected with the given parts, in their order, as written', () => {
    const services = newServices();
    const mono = addBank(services, 'Monobank');
    addAccount(services, { institution_id: mono.id, name: 'Black' });
    expect(found(services, { institution: 'monobank', name: 'Blak' })).toBe(
      "Couldn't find the account by institution=monobank, name=Blak",
    );
    expect(found(services, { last_four: ' 1234 ', name: 'Black', type: 'Card', institution: 'Revolut' })).toBe(
      "Couldn't find the account by institution=Revolut, type=Card, name=Black, last 4 digits=1234",
    );
    expect(services.accounts.lookup({ name: 'Blak' })).toEqual({
      ok: false,
      issues: [{ field: 'account_id', message: "Couldn't find the account by name=Blak" }],
    });
  });

  it('several matches with none or several active are rejected with Several accounts match', () => {
    const services = newServices();
    const mono = addBank(services, 'Monobank');
    const card = { institution_id: mono.id, name: 'Black', type: 'card' };
    addAccount(services, { ...card, last_four: '1234' });
    addAccount(services, { ...card, last_four: '7777' });
    addAccount(services, { institution_id: mono.id, name: 'Old', last_four: '1111', status: 'closed' });
    addAccount(services, { institution_id: mono.id, name: 'Old', last_four: '2222', status: 'closed' });
    expect(found(services, { institution: 'Monobank', name: 'Black' })).toBe(
      'Several accounts match institution=Monobank, name=Black',
    );
    expect(found(services, { name: 'Old' })).toBe('Several accounts match name=Old');
  });

  it('a given type that differs from the type of the named account finds no account', () => {
    const services = newServices();
    const mono = addBank(services, 'Monobank');
    addAccount(services, { institution_id: mono.id, name: 'Black', type: 'card', last_four: '1234' });
    expect(found(services, { institution: 'Monobank', type: 'Account', name: 'Black', last_four: '1234' })).toBe(
      "Couldn't find the account by institution=Monobank, type=Account, name=Black, last 4 digits=1234",
    );
  });

  it('the role is used in the messages', () => {
    const services = newServices();
    const mono = addBank(services, 'Monobank');
    addAccount(services, { institution_id: mono.id, name: 'Black', last_four: '1234' });
    addAccount(services, { institution_id: mono.id, name: 'Black', last_four: '7777' });
    expect(found(services, { name: 'Blak' }, 'from account')).toBe("Couldn't find the from account by name=Blak");
    expect(found(services, { name: 'Black' }, 'from account')).toBe('Several from accounts match name=Black');
    expect(found(services, {}, 'from account')).toBe('From account is required');
  });
});
