import { describe, it, expect } from 'vitest';
import { unwrap } from '../helpers';
import { addAccount, addBank, newServices } from './helpers';

describe('AccountService: identifiers', () => {
  it('an account keeps a list of identifiers, and last_four is always among them', () => {
    const services = newServices();
    const north = addBank(services, 'Northbank');
    const card = addAccount(services, {
      institution_id: north.id,
      name: 'Card',
      last_four: '1234',
      identifiers: ['UA21 3223 1300 0002 6007 2335 9012', ' E-Money ', ''],
    });
    expect(card.identifiers).toEqual(['1234', 'UA21 3223 1300 0002 6007 2335 9012', 'E-Money']);
    expect(services.accounts.get(card.id)?.identifiers).toEqual(card.identifiers);
    expect(unwrap(services.accounts.update(card.id, { identifiers: ['Wallet'] })).identifiers).toEqual([
      '1234',
      'Wallet',
    ]);
    expect(unwrap(services.accounts.update(card.id, { last_four: '5678' })).identifiers).toEqual(['5678', 'Wallet']);
    const plain = addAccount(services, { institution_id: north.id, name: 'Savings' });
    expect(plain.identifiers).toEqual([]);
    expect(services.accounts.list().items.map((account) => account.identifiers)).toEqual([['5678', 'Wallet'], []]);
  });

  it('an identifier used by another account of the institution is refused and names that account', () => {
    const services = newServices();
    const north = addBank(services, 'Northbank');
    addAccount(services, { institution_id: north.id, name: 'Black', last_four: '1234', identifiers: ['E-Money'] });
    const white = addAccount(services, { institution_id: north.id, name: 'White' });
    expect(services.accounts.update(white.id, { identifiers: ['e-money'] })).toEqual({
      ok: false,
      issues: [{ field: 'identifiers', message: 'Identifier "e-money" is used by account "Black"' }],
    });
    expect(services.accounts.create({ institution_id: north.id, name: 'Gray', identifiers: ['12 34'] })).toEqual({
      ok: false,
      issues: [{ field: 'identifiers', message: 'Identifier "12 34" is used by account "Black"' }],
    });
    expect(services.accounts.get(white.id)?.identifiers).toEqual([]);
    // Two cards of one institution may end with the same digits.
    expect(unwrap(services.accounts.update(white.id, { last_four: '1234' })).identifiers).toEqual(['1234']);
  });

  it('the same identifier is allowed in another institution', () => {
    const services = newServices();
    const north = addBank(services, 'Northbank');
    const south = addBank(services, 'Southbank');
    addAccount(services, { institution_id: north.id, name: 'Black', last_four: '1234', identifiers: ['E-Money'] });
    const other = addAccount(services, {
      institution_id: south.id,
      name: 'Black',
      last_four: '1234',
      identifiers: ['E-Money'],
    });
    expect(other.identifiers).toEqual(['1234', 'E-Money']);
  });
});
