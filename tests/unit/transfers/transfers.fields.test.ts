import { describe, it, expect } from 'vitest';
import { unwrap } from '../helpers';
import { addAccount, addTransfer, issuesOf, received, sent, setup } from './helpers';

describe('TransferService fields', () => {
  it('a side without its account, date, amount, or currency is rejected under that field', () => {
    const { services, black } = setup();
    const { from_account_id, sent_date, ...rest } = sent(black.id);
    expect(issuesOf(services.transfers.create(rest))).toEqual([
      ['from_account_id', 'From account is required'],
      ['sent_date', 'Sent date is required'],
    ]);
    expect(issuesOf(services.transfers.create({ from_account_id, sent_date, sent_description: 'x' }))).toEqual([
      ['sent_amount', 'Sent amount is required'],
      ['sent_currency', 'Sent currency is required'],
    ]);
    expect(issuesOf(services.transfers.create({ ...sent(black.id), received_description: 'salary' }))).toEqual([
      ['to_account_id', 'To account is required'],
      ['received_date', 'Received date is required'],
      ['received_amount', 'Received amount is required'],
      ['received_currency', 'Received currency is required'],
    ]);
  });

  it('an amount of 0 or less is rejected', () => {
    const { services, black } = setup();
    expect(issuesOf(services.transfers.create(sent(black.id, { sent_amount: 0 })))).toEqual([
      ['sent_amount', 'Sent amount must be greater than 0'],
    ]);
    expect(issuesOf(services.transfers.create(received(black.id, { received_amount: -5 })))).toEqual([
      ['received_amount', 'Received amount must be greater than 0'],
    ]);
  });

  it('a type other than transfer, atm, fx is rejected', () => {
    const { services, black } = setup();
    expect(issuesOf(services.transfers.create({ ...sent(black.id), type: 'wire' }))).toEqual([
      ['type', 'Invalid type: wire. Expected format: transfer | atm | fx | crypto'],
    ]);
  });

  it('in one currency a received amount above the sent one is rejected; in two currencies it is taken', () => {
    const { services, black, white } = setup();
    const both = (values: Record<string, unknown>) => ({ ...sent(black.id), ...received(white.id, values) });
    expect(issuesOf(services.transfers.create(both({ received_amount: 100.01 })))).toEqual([
      ['received_amount', 'Received amount cannot be greater than the sent amount'],
    ]);
    expect(issuesOf(services.transfers.create(both({ received_amount: 100 })))).toBe('ok');
    expect(issuesOf(services.transfers.create(both({ received_amount: 95 })))).toBe('ok');
    expect(issuesOf(services.transfers.create(both({ received_amount: 2500, received_currency: 'CZK' })))).toBe('ok');
  });

  it('a received date before the sent date is rejected; the same day and a later one are taken', () => {
    const { services, black, white } = setup();
    const both = (date: string) => ({ ...sent(black.id), ...received(white.id, { received_date: date }) });
    expect(issuesOf(services.transfers.create(both('2026-03-09')))).toEqual([
      ['received_date', 'Received date cannot be before the sent date'],
    ]);
    expect(issuesOf(services.transfers.create(both('2026-03-10')))).toBe('ok');
    expect(issuesOf(services.transfers.create(both('2026-03-12')))).toBe('ok');
    // A date that is not a day of the calendar, or is in the future, is rejected by its own field.
    expect(issuesOf(services.transfers.create(sent(black.id, { sent_date: '2026-04-01' })))).not.toBe('ok');
  });

  it('the same account on both sides is rejected, and accepted when the two currencies differ', () => {
    const { services, wallet } = setup();
    expect(issuesOf(services.transfers.create({ ...sent(wallet.id), ...received(wallet.id) }))).toEqual([
      ['to_account_id', 'From and to accounts are the same'],
    ]);
    const exchanged = {
      ...sent(wallet.id),
      ...received(wallet.id, { received_amount: 2500, received_currency: 'CZK' }),
    };
    expect(addTransfer(services, { ...exchanged, type: 'fx' })).toMatchObject({ received_currency: 'CZK' });
  });

  it('a side whose account has a currency rejects another currency, under the currency of that side', () => {
    const { services, mono, black } = setup();
    const uah = addAccount(services, { institution_id: mono.id, name: 'UAH card', currency: 'UAH' });
    expect(issuesOf(services.transfers.create(sent(uah.id)))).toEqual([['sent_currency', 'UAH Account is selected']]);
    expect(issuesOf(services.transfers.create({ ...sent(black.id), ...received(uah.id) }))).toEqual([
      ['received_currency', 'UAH Account is selected'],
    ]);
    expect(issuesOf(services.transfers.create(received(uah.id, { received_currency: 'UAH' })))).toBe('ok');
  });

  it('with both sides a transfer is in one currency and an FX in two; one side and an ATM take any', () => {
    const { services, black, white, wallet } = setup();
    const koruna = { received_amount: 2500, received_currency: 'CZK' };
    const typed = (type: string | undefined, input: object) =>
      issuesOf(services.transfers.create({ ...input, ...(type && { type }) }));
    expect(typed('transfer', { ...sent(black.id), ...received(white.id, koruna) })).toEqual([
      [undefined, 'A transfer between two currencies is an FX'],
    ]);
    expect(typed('fx', { ...sent(black.id), ...received(white.id) })).toEqual([
      [undefined, 'An FX transfer needs two currencies'],
    ]);
    expect(typed('fx', { ...sent(black.id), ...received(white.id, koruna) })).toBe('ok');
    expect(typed('transfer', { ...sent(black.id), ...received(white.id) })).toBe('ok');
    expect(typed('fx', sent(black.id))).toBe('ok');
    expect(typed('transfer', received(white.id, koruna))).toBe('ok');
    expect(typed('atm', { ...sent(black.id), ...received(wallet.id, koruna) })).toBe('ok');
    // A type that is not given is worked out from the currencies.
    const made = unwrap(services.transfers.create({ ...sent(black.id), ...received(white.id, koruna) }));
    expect(made.type).toBe('fx');
    // An update is checked against the transfer as it is after the change.
    const euro = { received_currency: 'EUR', received_amount: 100 };
    expect(issuesOf(services.transfers.update(made.id, euro))).toEqual([
      [undefined, 'An FX transfer needs two currencies'],
    ]);
    expect(issuesOf(services.transfers.update(made.id, { ...euro, type: 'transfer' }))).toBe('ok');
  });

  it('an ATM transfer with both sides takes one account of Cash and one that is not; with one side any account', () => {
    const { services, black, white, wallet, safe } = setup();
    const atm = (input: object) => issuesOf(services.transfers.create({ ...input, type: 'atm' }));
    expect(atm({ ...sent(black.id), ...received(white.id) })).toEqual([
      [undefined, 'An ATM transfer cannot have two bank accounts'],
    ]);
    expect(atm({ ...sent(wallet.id), ...received(safe.id) })).toEqual([
      [undefined, 'An ATM transfer needs a bank account on one side'],
    ]);
    expect(atm({ ...sent(black.id), ...received(wallet.id) })).toBe('ok');
    expect(atm({ ...sent(wallet.id), ...received(black.id) })).toBe('ok');
    expect(atm(sent(black.id))).toBe('ok');
    expect(atm(received(wallet.id))).toBe('ok');
    // Another type moves money between any two accounts.
    expect(issuesOf(services.transfers.create({ ...sent(wallet.id), ...received(safe.id) }))).toBe('ok');
  });
});

describe('TransferService: the decimals of an amount', () => {
  it('an amount takes 8 decimals and is rejected with more', () => {
    const { services, black } = setup();
    expect(addTransfer(services, sent(black.id, { sent_amount: 0.12345678 })).sent_amount).toBe(0.12345678);
    expect(issuesOf(services.transfers.create(sent(black.id, { sent_amount: 0.123456789 })))).toEqual([
      ['sent_amount', 'Sent amount must have 8 decimals or less'],
    ]);
    expect(issuesOf(services.transfers.create(received(black.id, { received_amount: 1.000000001 })))).toEqual([
      ['received_amount', 'Received amount must have 8 decimals or less'],
    ]);
  });

  it('two amounts that differ in the eighth decimal are not the same in an import', () => {
    const { services, black } = setup();
    addTransfer(services, sent(black.id, { sent_amount: 0.00000001 }));
    const header = ['from_institution', 'from_account', 'sent_date', 'sent_amount', 'sent_currency'];
    const result = services.transfers.import([header, ['Monobank', 'Black', '2026-03-10', '0.00000002', 'EUR']]);
    expect([result.imported, result.duplicates]).toEqual([1, 0]);
    const again = services.transfers.import([header, ['Monobank', 'Black', '2026-03-10', '0.00000001', 'EUR']]);
    expect([again.imported, again.duplicates]).toEqual([0, 1]);
  });
});
