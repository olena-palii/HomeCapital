import { describe, it, expect } from 'vitest';
import { unwrap } from '../helpers';
import { addAccount, addBank, newServices } from './helpers';

describe('AccountService', () => {
  it('an account added with an institution and a name is an active multi-currency account of the type account', () => {
    const services = newServices();
    const mono = addBank(services, 'Monobank');
    const account = unwrap(services.accounts.create({ institution_id: mono.id, name: 'Black' }));
    expect(account).toMatchObject({
      institution_id: mono.id,
      name: 'Black',
      currency: null,
      type: 'account',
      last_four: null,
      status: 'active',
    });
    expect(services.accounts.list().items.map((a) => a.name)).toEqual(['Black']);
  });

  it('last four digits must be 4 digits', () => {
    const services = newServices();
    const mono = addBank(services, 'Monobank');
    for (const last_four of ['123', '12345', '12a4'])
      expect(services.accounts.create({ institution_id: mono.id, name: 'Black', last_four })).toEqual({
        ok: false,
        issues: [{ field: 'last_four', message: 'Last four digits must be 4 digits' }],
      });
    expect(addAccount(services, { institution_id: mono.id, name: 'Black', last_four: '1234' }).last_four).toBe('1234');
  });

  it('accounts of one institution with one name differ by their last four digits, and not by type, currency, or status', () => {
    const services = newServices();
    const mono = addBank(services, 'Monobank');
    const privat = addBank(services, 'Privatbank');
    const black = addAccount(services, { institution_id: mono.id, name: 'Black', last_four: '1234' });
    const duplicate = { ok: false, issues: [{ message: 'Duplicate entry' }] };
    expect(
      services.accounts.create({
        institution_id: mono.id,
        name: 'black',
        last_four: '1234',
        type: 'card',
        currency: 'UAH',
        status: 'closed',
      }),
    ).toEqual(duplicate);
    const other = addAccount(services, { institution_id: mono.id, name: 'Black', last_four: '5678' });
    addAccount(services, { institution_id: mono.id, name: 'Black' });
    addAccount(services, { institution_id: privat.id, name: 'Black', last_four: '1234' });
    expect(services.accounts.update(other.id, { last_four: '1234' })).toEqual(duplicate);
    expect(unwrap(services.accounts.update(black.id, { type: 'card' })).type).toBe('card');
    expect(services.accounts.batchUpdate([black.id], { institution_id: privat.id })).toEqual(duplicate);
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

  it('search finds accounts by their name, their last four digits, and the name of their institution', () => {
    const services = newServices();
    const mono = addBank(services, 'Monobank');
    const privat = addBank(services, 'Privatbank');
    addAccount(services, { institution_id: mono.id, name: 'Black', last_four: '1234' });
    addAccount(services, { institution_id: mono.id, name: 'White' });
    addAccount(services, { institution_id: privat.id, name: 'Mono savings' });
    addAccount(services, { name: 'Wallet' });
    const found = (search: string) =>
      services.accounts
        .list({ search })
        .items.map((a) => `${a.institution} ${a.name}`)
        .sort();
    expect(found('MONO')).toEqual(['Monobank Black', 'Monobank White', 'Privatbank Mono savings']);
    expect(found('privat')).toEqual(['Privatbank Mono savings']);
    expect(found('cash')).toEqual(['Cash Wallet']);
    expect(found('123')).toEqual(['Monobank Black']);
    expect(found('nothing')).toEqual([]);
  });

  it('choices list active accounts before closed ones, the accounts of Cash first, then by institution name and by name', () => {
    const services = newServices();
    const mono = addBank(services, 'Monobank');
    const alfa = addBank(services, 'Alfa');
    addAccount(services, { institution_id: mono.id, name: 'White', last_four: '1234' });
    addAccount(services, { institution_id: mono.id, name: 'Black' });
    addAccount(services, { institution_id: alfa.id, name: 'Old', status: 'closed' });
    addAccount(services, { institution_id: alfa.id, name: 'Main' });
    addAccount(services, { name: 'Wallet' });
    addAccount(services, { name: 'Safe', status: 'closed' });
    expect(services.accounts.choices().map((a) => a.label)).toEqual([
      'Cash - Wallet',
      'Alfa - Main',
      'Monobank - Black',
      'Monobank - White •• 1234',
      'Cash - Safe',
      'Alfa - Old',
    ]);
  });

  it('batch update renames accounts that differ in their last four digits, and rejects a name that makes two the same', () => {
    const services = newServices();
    const mono = addBank(services, 'Monobank');
    const card = { institution_id: mono.id, type: 'card' };
    const first = addAccount(services, { ...card, name: 'Чорна', last_four: '1111' });
    const second = addAccount(services, { ...card, name: 'Чорна', last_four: '2222' });
    const white = addAccount(services, { ...card, name: 'White', last_four: '1111' });
    const plain = addAccount(services, { institution_id: mono.id, name: 'Plain' });
    const names = (...ids: number[]) => ids.map((id) => services.accounts.get(id)?.name);
    const duplicate = { ok: false, issues: [{ message: 'Duplicate entry' }] };

    expect(unwrap(services.accounts.batchValues([first.id, second.id]))).toMatchObject({ name: 'Чорна' });
    expect(unwrap(services.accounts.batchUpdate([first.id, second.id], { name: 'Black' }))).toEqual({ updated: 2 });
    expect(names(first.id, second.id)).toEqual(['Black', 'Black']);

    // White •• 1111 would be the same as Black •• 1111; two accounts without digits would be the same too.
    expect(services.accounts.batchUpdate([white.id], { name: 'black' })).toEqual(duplicate);
    const other = addAccount(services, { institution_id: mono.id, name: 'Other' });
    expect(services.accounts.batchUpdate([plain.id, other.id], { name: 'Savings' })).toEqual(duplicate);
    expect(names(white.id, plain.id, other.id)).toEqual(['White', 'Plain', 'Other']);
    expect(services.accounts.batchUpdate([white.id], { name: '' })).toMatchObject({ ok: false });
  });
});
