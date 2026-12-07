import { describe, it, expect } from 'vitest';
import { unwrap } from '../helpers';
import { addAccount, addBank, newServices } from './helpers';

describe('AccountService', () => {
  it('an account added with an institution and a name is an active multi-currency account', () => {
    const services = newServices();
    const mono = addBank(services, 'Monobank');
    const account = unwrap(services.accounts.create({ institution_id: mono.id, name: 'Black' }));
    expect(account).toMatchObject({
      institution_id: mono.id,
      name: 'Black',
      currency: null,
      status: 'active',
    });
    expect(services.accounts.list().items.map((a) => a.name)).toEqual(['Black']);
  });

  it('accounts of one institution with one name differ by their shown number, and are the same without numbers', () => {
    const services = newServices();
    const fio = addBank(services, 'Fio');
    const north = addBank(services, 'Northbank');
    const duplicate = { ok: false, issues: [{ message: 'Duplicate entry' }] };
    const main = addAccount(services, { institution_id: fio.id, name: 'Main', account_number: '4711223344/2010' });
    // The same shown number, 47••••3344, of another account number, in another currency and status.
    expect(
      services.accounts.create({
        institution_id: fio.id,
        name: 'main',
        account_number: '47 0000 3344/0100',
        currency: 'CZK',
        status: 'closed',
      }),
    ).toEqual(duplicate);
    const other = addAccount(services, { institution_id: fio.id, name: 'Main', account_number: '1234567890' });
    const plain = addAccount(services, { institution_id: fio.id, name: 'Main' });
    expect(services.accounts.create({ institution_id: fio.id, name: 'MAIN' })).toEqual(duplicate);
    addAccount(services, { institution_id: north.id, name: 'Main', account_number: '4711223344/2010' });
    expect(services.accounts.update(other.id, { account_number: '4712343344/0000' })).toEqual(duplicate);
    expect(services.accounts.update(plain.id, { account_number: '4711113344' })).toEqual(duplicate);
    expect(services.accounts.batchUpdate([main.id], { institution_id: north.id })).toEqual(duplicate);
  });

  it('the label of an account shows its currency and its shortened account number, else IBAN', () => {
    const services = newServices();
    const fio = addBank(services, 'Fio');
    const mono = addBank(services, 'Monobank');
    addAccount(services, {
      institution_id: fio.id,
      name: 'Main',
      currency: 'CZK',
      account_number: '4711223344/2010',
      iban: 'CZ6508000000192000145399',
    });
    addAccount(services, {
      institution_id: mono.id,
      name: 'UAH',
      currency: 'UAH',
      iban: 'UA44 1234 5600 0000 0012 3456 0005',
    });
    addAccount(services, { institution_id: mono.id, name: 'Wise', account_number: '5500112241/TESTUS33' });
    addAccount(services, { institution_id: mono.id, name: 'Short', account_number: '12 34 56' });
    addAccount(services, { name: 'Wallet' });
    expect(services.accounts.choices().map((a) => a.label)).toEqual([
      'Cash - Wallet',
      'Fio - Main CZK 47••••3344',
      'Monobank - Short 123456',
      'Monobank - UAH UAH UA44••••0005',
      'Monobank - Wise 55••••2241',
    ]);
  });

  it('sorting by institution orders accounts by the name of the institution', () => {
    const services = newServices();
    // Added in an order that is not the order of the names.
    const revolut = addBank(services, 'Revolut');
    const alfa = addBank(services, 'alfa');
    addAccount(services, { institution_id: revolut.id, name: 'Main' });
    addAccount(services, { name: 'Wallet' });
    addAccount(services, { institution_id: alfa.id, name: 'Main' });
    const sorted = (sortOrder: 'asc' | 'desc') =>
      services.accounts.list({ sortBy: 'institution_id', sortOrder }).items.map((a) => a.institution);
    expect(sorted('asc')).toEqual(['alfa', 'Cash', 'Revolut']);
    expect(sorted('desc')).toEqual(['Revolut', 'Cash', 'alfa']);
  });

  it('list searches and sorts by the numbers, and filters by institution and status', () => {
    const services = newServices();
    const mono = addBank(services, 'Monobank');
    const privat = addBank(services, 'Privatbank');
    addAccount(services, { institution_id: mono.id, name: 'Black', account_number: '26201234' });
    addAccount(services, { institution_id: mono.id, name: 'White', iban: 'UA44 1234 5600 0000 0012 3456 0005' });
    addAccount(services, { institution_id: privat.id, name: 'Mono savings', status: 'closed' });
    addAccount(services, { name: 'Wallet' });
    const found = (search: string) =>
      services.accounts
        .list({ search })
        .items.map((a) => `${a.institution} ${a.name}`)
        .sort();
    expect(found('MONO')).toEqual(['Monobank Black', 'Monobank White', 'Privatbank Mono savings']);
    expect(found('privat')).toEqual(['Privatbank Mono savings']);
    expect(found('cash')).toEqual(['Cash Wallet']);
    expect(found('6201')).toEqual(['Monobank Black']);
    expect(found('3456')).toEqual(['Monobank White']);
    expect(found('nothing')).toEqual([]);
    const names = (options: Parameters<typeof services.accounts.list>[0]) =>
      services.accounts.list(options).items.map((a) => a.name);
    expect(names({ sortBy: 'account_number', sortOrder: 'desc' }).slice(0, 1)).toEqual(['Black']);
    expect(names({ sortBy: 'iban', sortOrder: 'desc' }).slice(0, 1)).toEqual(['White']);
    expect(names({ institution_id: [mono.id] })).toEqual(['Black', 'White']);
    expect(names({ status: ['closed'] })).toEqual(['Mono savings']);
  });

  it('choices list active accounts before closed ones, the accounts of Cash first, then by institution name and by name', () => {
    const services = newServices();
    const mono = addBank(services, 'Monobank');
    const alfa = addBank(services, 'Alfa');
    addAccount(services, { institution_id: mono.id, name: 'White', account_number: '26201234' });
    addAccount(services, { institution_id: mono.id, name: 'Black' });
    addAccount(services, { institution_id: alfa.id, name: 'Old', status: 'closed' });
    addAccount(services, { institution_id: alfa.id, name: 'Main' });
    addAccount(services, { name: 'Wallet' });
    addAccount(services, { name: 'Safe', status: 'closed' });
    expect(services.accounts.choices().map((a) => a.label)).toEqual([
      'Cash - Wallet',
      'Alfa - Main',
      'Monobank - Black',
      'Monobank - White 26••••1234',
      'Cash - Safe',
      'Alfa - Old',
    ]);
  });

  it('a batch update takes institution, name, currency, and status only', () => {
    const services = newServices();
    const mono = addBank(services, 'Monobank');
    const north = addBank(services, 'Northbank');
    const first = addAccount(services, { institution_id: mono.id, name: 'Чорна', account_number: '1111111111' });
    const second = addAccount(services, { institution_id: mono.id, name: 'Чорна', account_number: '2222222222' });
    const white = addAccount(services, { institution_id: mono.id, name: 'White', account_number: '11 0000 1111' });
    const plain = addAccount(services, { institution_id: mono.id, name: 'Plain' });
    const names = (...ids: number[]) => ids.map((id) => services.accounts.get(id)?.name);
    const duplicate = { ok: false, issues: [{ message: 'Duplicate entry' }] };

    expect(unwrap(services.accounts.batchValues([first.id, second.id]))).toMatchObject({ name: 'Чорна' });
    expect(unwrap(services.accounts.batchUpdate([first.id, second.id], { name: 'Black' }))).toEqual({ updated: 2 });
    expect(names(first.id, second.id)).toEqual(['Black', 'Black']);

    // White 11••••1111 would be the same as Black 11••••1111; two accounts without numbers would be the same too.
    expect(services.accounts.batchUpdate([white.id], { name: 'black' })).toEqual(duplicate);
    const other = addAccount(services, { institution_id: mono.id, name: 'Other' });
    expect(services.accounts.batchUpdate([plain.id, other.id], { name: 'Savings' })).toEqual(duplicate);
    expect(names(white.id, plain.id, other.id)).toEqual(['White', 'Plain', 'Other']);
    expect(services.accounts.batchUpdate([white.id], { name: '' })).toMatchObject({ ok: false });

    unwrap(
      services.accounts.batchUpdate([first.id, second.id], {
        institution_id: north.id,
        currency: 'UAH',
        status: 'closed',
      }),
    );
    expect([services.accounts.get(first.id), services.accounts.get(second.id)]).toMatchObject([
      { institution_id: north.id, currency: 'UAH', status: 'closed', account_number: '1111111111' },
      { institution_id: north.id, currency: 'UAH', status: 'closed', account_number: '2222222222' },
    ]);
    for (const patch of [{ account_number: '9999999999' }, { iban: 'UA441234560000000012345600 05' }])
      expect(services.accounts.batchUpdate([first.id], patch)).toMatchObject({ ok: false });
  });
});
