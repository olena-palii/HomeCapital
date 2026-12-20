import { describe, it, expect } from 'vitest';
import type { AccountCriteria } from '@services';
import { unwrap } from '../helpers';
import { addAccount, addBank, newServices } from './helpers';
import type { Services } from './helpers';

const idOrIssue = (services: Services, criteria: AccountCriteria, role?: string) => {
  const result = services.accounts.lookup(criteria, role);
  return result.ok ? result.data.id : result.issues.map((issue) => issue.message).join('; ');
};

describe('AccountService.lookup', () => {
  it('a row names an account by its name, by its number, or by both, within the institution when it is given', () => {
    const services = newServices();
    const fio = addBank(services, 'Fio');
    const north = addBank(services, 'Northbank');
    const main = addAccount(services, { institution_id: fio.id, name: 'Main', account_number: '4711223344/2010' });
    const plain = addAccount(services, { institution_id: fio.id, name: 'Main' });
    const savings = addAccount(services, { institution_id: fio.id, name: 'Savings', iban: 'CZ6508000000192000145399' });
    const other = addAccount(services, { institution_id: north.id, name: 'Main', account_number: '4711223344/0100' });
    expect(idOrIssue(services, { institution: 'Fio', name: 'Main', number: '4711223344/2010' })).toBe(main.id);
    const institutionAndNameWithoutNumber = { institution: 'Fio', name: 'Main' };
    expect(idOrIssue(services, institutionAndNameWithoutNumber)).toBe(plain.id);
    expect(idOrIssue(services, { institution: 'Fio', name: 'Main', number: '' })).toBe(plain.id);
    expect(idOrIssue(services, { name: 'Savings' })).toBe(savings.id);
    expect(idOrIssue(services, { number: 'CZ65 0800 0000 1920 0014 5399' })).toBe(savings.id);
    expect(idOrIssue(services, { institution: 'Northbank', number: '4711223344/0100' })).toBe(other.id);
    expect(idOrIssue(services, { institution: 'Northbank' })).toBe(other.id);
    expect(idOrIssue(services, { institution: 'Fio', name: 'Savings', number: '4711223344' })).toBe(
      "Couldn't find the account by institution=Fio, name=Savings, number=4711223344",
    );
  });

  it('a number names an account by the whole number, then without the part after "/", then by its last four digits', () => {
    const services = newServices();
    const fio = addBank(services, 'Fio');
    const main = addAccount(services, { institution_id: fio.id, name: 'Main', account_number: '4711223344/2010' });
    const other = addAccount(services, { institution_id: fio.id, name: 'Other', account_number: '4711223344 2010' });
    const uah = addAccount(services, {
      institution_id: fio.id,
      name: 'UAH',
      iban: 'UA44 1234 5600 0000 0012 3456 0005',
    });
    const lastFourOfMain = '3344';
    addAccount(services, { institution_id: fio.id, name: 'Twin', account_number: `999999${lastFourOfMain}` });
    expect(idOrIssue(services, { institution: 'Fio', number: '4711223344/2010' })).toBe(main.id);
    expect(idOrIssue(services, { institution: 'Fio', number: '47112233442010' })).toBe(other.id);
    expect(idOrIssue(services, { institution: 'Fio', number: '4711223344/0800' })).toBe(main.id);
    expect(idOrIssue(services, { institution: 'Fio', number: 'UA..0005' })).toBe(uah.id);
    expect(idOrIssue(services, { institution: 'Fio', number: '**** 2010' })).toBe(other.id);
    expect(idOrIssue(services, { institution: 'Fio', number: '**** 3344' })).toBe(
      'Several accounts match institution=Fio, number=**** 3344',
    );
    expect(idOrIssue(services, { institution: 'Fio', number: '9876543210' })).toBe(
      "Couldn't find the account by institution=Fio, number=9876543210",
    );
  });

  it('of several accounts a row names, the only active one is taken; otherwise the row fails with the reason', () => {
    const services = newServices();
    const fio = addBank(services, 'Fio');
    const main = { institution_id: fio.id, name: 'Main' };
    addAccount(services, { ...main, account_number: '1111113344', status: 'closed' });
    const active = addAccount(services, { ...main, account_number: '2222223344' });
    addAccount(services, { ...main, account_number: '3333339999', status: 'closed' });
    expect(idOrIssue(services, { institution: 'Fio', name: 'Main', number: '3344' })).toBe(active.id);
    expect(idOrIssue(services, { name: 'Main' })).toBe(active.id);
    addAccount(services, { institution_id: fio.id, name: 'Old', account_number: '4444443344' });
    expect(idOrIssue(services, { institution: 'Fio', number: '3344' })).toBe(
      'Several accounts match institution=Fio, number=3344',
    );
    addAccount(services, { institution_id: fio.id, name: 'Gone', account_number: '1', status: 'closed' });
    addAccount(services, { institution_id: fio.id, name: 'Gone', account_number: '2', status: 'closed' });
    expect(idOrIssue(services, { name: 'Gone' })).toBe('Several accounts match name=Gone');
  });

  it('criteria without any part are rejected with Account is required', () => {
    const services = newServices();
    addAccount(services);
    expect(idOrIssue(services, {})).toBe('Account is required');
    expect(idOrIssue(services, { institution: ' ', name: null, number: '  ' })).toBe('Account is required');
    expect(services.accounts.lookup({})).toEqual({
      ok: false,
      issues: [{ field: 'account_id', message: 'Account is required' }],
    });
  });

  it('compares ignoring case and spaces, and takes a broker by its code', () => {
    const services = newServices();
    const xtb = unwrap(services.institutions.create({ name: 'XTB Broker', code: 'XTB', kind: 'broker' }));
    const named = unwrap(services.institutions.create({ name: 'IBKR', kind: 'bank' }));
    unwrap(services.institutions.create({ name: 'Interactive Brokers', code: 'IBKR', kind: 'broker' }));
    const inXtb = addAccount(services, { institution_id: xtb.id, name: 'Main', account_number: '26202234' });
    const inNamed = addAccount(services, { institution_id: named.id, name: 'Main', account_number: '26206001' });
    expect(idOrIssue(services, { institution: ' xtb ', name: ' main ', number: '2620 2234' })).toBe(inXtb.id);
    expect(idOrIssue(services, { institution: 'xtb broker' })).toBe(inXtb.id);
    expect(idOrIssue(services, { institution: 'ibkr' })).toBe(inNamed.id);
  });

  it('a row of Cash is found by its name', () => {
    const services = newServices();
    const wallet = addAccount(services, { name: 'Wallet' });
    expect(idOrIssue(services, { institution: 'Cash', name: 'wallet', number: '26201234' })).toBe(wallet.id);
    expect(idOrIssue(services, { name: 'Wallet', number: '26201234' })).toBe(
      "Couldn't find the account by name=Wallet, number=26201234",
    );
  });

  it('no match is rejected with the given parts, in their order, as written', () => {
    const services = newServices();
    const mono = addBank(services, 'Monobank');
    addAccount(services, { institution_id: mono.id, name: 'Black' });
    expect(idOrIssue(services, { institution: 'monobank', name: 'Blak' })).toBe(
      "Couldn't find the account by institution=monobank, name=Blak",
    );
    expect(idOrIssue(services, { number: ' 1234 ', name: 'Black', institution: 'Revolut' })).toBe(
      "Couldn't find the account by institution=Revolut, name=Black, number=1234",
    );
  });

  it('the role is used in the messages', () => {
    const services = newServices();
    const mono = addBank(services, 'Monobank');
    addAccount(services, { institution_id: mono.id, name: 'Black', account_number: '26201234' });
    addAccount(services, { institution_id: mono.id, name: 'Black', account_number: '26207777' });
    expect(idOrIssue(services, { name: 'Blak' }, 'from account')).toBe("Couldn't find the from account by name=Blak");
    expect(idOrIssue(services, { name: 'Black' }, 'from account')).toBe('Several from accounts match name=Black');
    expect(idOrIssue(services, {}, 'from account')).toBe('From account is required');
  });
});
