import { describe, it, expect } from 'vitest';
import { CASH_INSTITUTION_ID } from '@services';
import { unwrap } from '../helpers';
import { addAccount, addBank, newServices } from './helpers';

const CASH = { institution_id: CASH_INSTITUTION_ID, type: 'account', last_four: null };

describe('AccountService: accounts of Cash', () => {
  it('an account of Cash is of the type account and stores no last four digits', () => {
    const services = newServices();
    const mono = addBank(services, 'Monobank');

    const wallet = addAccount(services, { name: 'Wallet', type: 'card', last_four: '1234', currency: 'UAH' });
    expect(wallet).toMatchObject({ ...CASH, name: 'Wallet', currency: 'UAH' });

    expect(unwrap(services.accounts.update(wallet.id, { type: 'card', last_four: '1234' }))).toMatchObject(CASH);

    const card = addAccount(services, { institution_id: mono.id, name: 'Black', type: 'card', last_four: '1234' });
    expect(unwrap(services.accounts.update(card.id, { institution_id: CASH_INSTITUTION_ID }))).toMatchObject(CASH);

    const white = addAccount(services, { institution_id: mono.id, name: 'White', type: 'card', last_four: '5678' });
    unwrap(services.accounts.batchUpdate([white.id], { institution_id: CASH_INSTITUTION_ID }));
    unwrap(services.accounts.batchUpdate([wallet.id, white.id], { type: 'card' }));
    expect(services.accounts.get(white.id)).toMatchObject(CASH);
    expect(services.accounts.get(wallet.id)).toMatchObject(CASH);

    const imported = services.accounts.import([
      ['institution', 'name', 'type', 'last_four'],
      ['Cash', 'Safe', 'card', '9999'],
    ]);
    expect([imported.imported, imported.failed]).toEqual([1, 0]);
    expect(services.accounts.list({ search: 'Safe' }).items[0]).toMatchObject(CASH);
  });

  it('accounts moved to Cash together must differ without their last four digits', () => {
    const services = newServices();
    const mono = addBank(services, 'Monobank');
    addAccount(services, { name: 'Wallet' });
    const wallet = addAccount(services, { institution_id: mono.id, name: 'Wallet', type: 'card', last_four: '1234' });
    const first = addAccount(services, { institution_id: mono.id, name: 'Black', type: 'card', last_four: '1111' });
    const second = addAccount(services, { institution_id: mono.id, name: 'Black', type: 'card', last_four: '2222' });
    const duplicate = { ok: false, issues: [{ message: 'Duplicate entry' }] };

    expect(services.accounts.batchUpdate([wallet.id], { institution_id: CASH_INSTITUTION_ID })).toEqual(duplicate);
    expect(services.accounts.batchUpdate([first.id, second.id], { institution_id: CASH_INSTITUTION_ID })).toEqual(
      duplicate,
    );
    expect(services.accounts.get(wallet.id)).toMatchObject({ institution_id: mono.id, last_four: '1234' });
  });
});
