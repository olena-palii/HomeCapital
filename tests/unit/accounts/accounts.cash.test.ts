import { describe, it, expect } from 'vitest';
import { CASH_INSTITUTION_ID } from '@services';
import { unwrap } from '../helpers';
import { addAccount, addBank, newServices } from './helpers';

const CASH = { institution_id: CASH_INSTITUTION_ID, account_number: null, iban: null };
const NUMBERS = { account_number: '4711223344/2010', iban: 'CZ6508000000192000145399' };

describe('AccountService: accounts of Cash', () => {
  it('an account of Cash has no numbers, whatever is sent, and loses them when moved to Cash', () => {
    const services = newServices();
    const fio = addBank(services, 'Fio');

    const wallet = addAccount(services, { name: 'Wallet', currency: 'UAH', ...NUMBERS });
    expect(wallet).toMatchObject({ ...CASH, name: 'Wallet', currency: 'UAH' });

    expect(unwrap(services.accounts.update(wallet.id, NUMBERS))).toMatchObject(CASH);

    const main = addAccount(services, { institution_id: fio.id, name: 'Main', ...NUMBERS });
    expect(unwrap(services.accounts.update(main.id, { institution_id: CASH_INSTITUTION_ID }))).toMatchObject(CASH);

    const savings = addAccount(services, {
      institution_id: fio.id,
      name: 'Savings',
      account_number: '1111111111',
      iban: 'CZ6508000000192000145300',
    });
    unwrap(services.accounts.batchUpdate([savings.id], { institution_id: CASH_INSTITUTION_ID }));
    expect(services.accounts.get(savings.id)).toMatchObject(CASH);

    const imported = services.accounts.import([
      ['institution', 'name', 'account_number', 'iban'],
      ['Cash', 'Safe', '9999999999', 'CZ6508000000192000145311'],
    ]);
    expect([imported.imported, imported.failed]).toEqual([1, 0]);
    expect(services.accounts.list({ search: 'Safe' }).items[0]).toMatchObject(CASH);
  });

  it('accounts moved to Cash together must differ without their numbers', () => {
    const services = newServices();
    const fio = addBank(services, 'Fio');
    addAccount(services, { name: 'Wallet' });
    const wallet = addAccount(services, { institution_id: fio.id, name: 'Wallet', account_number: '1234567890' });
    const first = addAccount(services, { institution_id: fio.id, name: 'Main', account_number: '1111111111' });
    const second = addAccount(services, { institution_id: fio.id, name: 'Main', account_number: '2222222222' });
    const duplicate = { ok: false, issues: [{ message: 'Duplicate entry' }] };

    expect(services.accounts.batchUpdate([wallet.id], { institution_id: CASH_INSTITUTION_ID })).toEqual(duplicate);
    expect(services.accounts.batchUpdate([first.id, second.id], { institution_id: CASH_INSTITUTION_ID })).toEqual(
      duplicate,
    );
    expect(services.accounts.get(wallet.id)).toMatchObject({ institution_id: fio.id, account_number: '1234567890' });
  });

  it('an account with cards does not move to Cash', () => {
    const services = newServices();
    const fio = addBank(services, 'Fio');
    const main = addAccount(services, { institution_id: fio.id, name: 'Main', ...NUMBERS });
    const plain = addAccount(services, { institution_id: fio.id, name: 'Plain' });
    unwrap(services.cards.create({ account_id: main.id, name: 'Black', last_four: '0727' }));
    const kept = {
      ok: false,
      issues: [{ field: 'institution_id', message: 'Accounts with cards cannot move to Cash' }],
    };
    expect(services.accounts.update(main.id, { institution_id: CASH_INSTITUTION_ID })).toEqual(kept);
    expect(services.accounts.batchUpdate([plain.id, main.id], { institution_id: CASH_INSTITUTION_ID })).toEqual(kept);
    expect(services.accounts.get(main.id)).toMatchObject({ institution_id: fio.id, ...NUMBERS });
    expect(services.accounts.get(plain.id)?.institution_id).toBe(fio.id);
  });
});
