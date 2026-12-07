import { describe, it, expect } from 'vitest';
import { unwrap } from '../helpers';
import { addAccount, importInto, picked, setup, stepOf } from './helpers';
import type { Services } from './helpers';

const HEADER = ['date', 'account_number', 'original_amount', 'original_currency'];
const CARDS = ['date', 'card_number', 'original_amount', 'original_currency'];
/** A row of 10 in a currency on 2026-03-10 of the account this number names. */
const line = (number: string, currency = 'EUR', date = '2026-03-10') => [date, number, '10', currency];
/** The error of each failed row. */
const errors = (result: { failedRows: string[][] }) =>
  result.failedRows.slice(1).map((cells) => cells[cells.length - 1]);

/** Creates a card of an account. */
const card = (services: Services, account_id: number, last_four: string, input: Record<string, unknown> = {}) =>
  unwrap(services.cards.create({ account_id, name: 'Card', last_four, currency: 'EUR', ...input }));

describe('TransactionService.importStatement: the accounts of a file', () => {
  it('a card number names the account of the card whose last four digits end it, closed cards included', () => {
    const { services, mono, black, main } = setup();
    card(services, black.id, '0411', { status: 'closed' });
    card(services, main.id, '4410', { currency: null });
    const result = importInto(services, mono.id, undefined, [
      CARDS,
      line('4000 **** **** 0411'),
      line('**** 4410'),
      line('4410'),
    ]);
    expect([result.imported, result.failed]).toEqual([3, 0]);
    expect(picked(services, ['account_id'])).toEqual([
      { account_id: black.id },
      { account_id: main.id },
      { account_id: main.id },
    ]);
  });

  it('of several cards with those digits, the only active one is taken; otherwise the row fails with Several cards end with 0411', () => {
    const { services, mono, black, main } = setup();
    card(services, black.id, '0411', { status: 'closed' });
    card(services, main.id, '0411', { currency: null });
    card(services, black.id, '7777');
    card(services, main.id, '7777', { currency: null });
    const other = addAccount(services, { institution_id: mono.id, name: 'Other', currency: 'EUR' });
    card(services, other.id, '1111', { status: 'closed' });
    card(services, black.id, '1111', { name: 'Old', status: 'closed' });
    const result = importInto(services, mono.id, undefined, [
      CARDS,
      line('**** 0411'),
      line('**** 7777'),
      line('**** 1111'),
    ]);
    expect([result.imported, result.failed]).toEqual([1, 2]);
    expect(picked(services, ['account_id'])).toEqual([{ account_id: main.id }]);
    expect(errors(result)).toEqual(['Several cards end with 7777', 'Several cards end with 1111']);
  });

  it('a card number no card has fails its row with Card "..." not found, and the row does not fall back', () => {
    const { services, mono, black } = setup();
    const result = importInto(services, mono.id, black.id, [
      ['date', 'card_number', 'account_number', 'original_amount', 'original_currency'],
      ['2026-03-10', '**** 9999', '26201234', '10', 'EUR'],
    ]);
    expect([result.imported, result.failed]).toEqual([0, 1]);
    expect(errors(result)).toEqual(['Card "**** 9999" not found']);
  });

  it('a row of a card without a currency takes the currency of the card, before the one of its account', () => {
    const { services, mono, black, main } = setup();
    card(services, main.id, '4410', { currency: 'USD' });
    card(services, main.id, '7777', { currency: null });
    card(services, black.id, '0411');
    const result = importInto(services, mono.id, undefined, [
      ['date', 'card_number', 'original_amount', 'original_currency'],
      ['2026-03-10', '**** 4410', '10', ''],
      ['2026-03-11', '**** 4410', '10', 'EUR'],
      ['2026-03-12', '**** 0411', '10', ''],
      ['2026-03-13', '**** 7777', '10', ''],
    ]);
    expect([result.imported, result.failed]).toEqual([3, 1]);
    expect(picked(services, ['account_id', 'original_currency'])).toEqual([
      { account_id: main.id, original_currency: 'USD' },
      { account_id: main.id, original_currency: 'EUR' },
      { account_id: black.id, original_currency: 'EUR' },
    ]);
    expect(errors(result)).toEqual(['Currency is required']);
    // A step that maps no currency takes it from the card too.
    const unmapped = importInto(services, mono.id, undefined, [
      ['date', 'card_number', 'original_amount'],
      ['2026-03-14', '**** 4410', '20'],
    ]);
    expect(unmapped.imported).toBe(1);
    expect(picked(services, ['original_currency']).pop()).toEqual({ original_currency: 'USD' });
  });

  it('rows of the account of the file take the currency of the card of the file when they have none', () => {
    const { services, mono, black, main } = setup();
    const universal = card(services, main.id, '4410', { currency: 'USD' });
    const header = ['date', 'original_amount', 'original_currency'];
    const result = importInto(
      services,
      mono.id,
      main.id,
      [header, ['2026-03-10', '10', ''], ['2026-03-11', '10', 'EUR']],
      { card_id: universal.id },
    );
    expect([result.imported, result.failed]).toEqual([2, 0]);
    expect(picked(services, ['account_id', 'original_currency'])).toEqual([
      { account_id: main.id, original_currency: 'USD' },
      { account_id: main.id, original_currency: 'EUR' },
    ]);
    expect(
      services.transactions.importStatement([stepOf([header, ['2026-03-12', '1', '']])], {
        institution_id: mono.id,
        account_id: black.id,
        card_id: universal.id,
        file_name: 'statement.csv',
      }),
    ).toEqual({ ok: false, issues: [{ field: 'card_id', message: 'Card must belong to the account of the file' }] });
  });

  it('a card number with fewer than four digits fails with Card number needs four digits', () => {
    const { services, mono, black } = setup();
    card(services, black.id, '0012');
    const result = importInto(services, mono.id, undefined, [CARDS, line('**12'), line('Visa')]);
    expect([result.imported, result.failed]).toEqual([0, 2]);
    expect(errors(result)).toEqual(['Card number needs four digits', 'Card number needs four digits']);
  });

  it('an account number names the account by its account number or IBAN: the whole number, then without the part after "/", then by its last four digits', () => {
    const { services, mono, black, main } = setup();
    const czk = addAccount(services, { institution_id: mono.id, name: 'CZK', account_number: '4711223344/2010' });
    const uah = addAccount(services, {
      institution_id: mono.id,
      name: 'UAH',
      iban: 'UA44 1234 5600 0000 0012 3456 0005',
    });
    addAccount(services, { institution_id: mono.id, name: 'Twin', account_number: '9999993344' });
    const result = importInto(services, mono.id, undefined, [
      HEADER,
      line('4711223344/2010'),
      line('4711223344/0800'),
      line('ua44 1234 5600 0000 0012 3456 0005'),
      line('UA..0005'),
      line('**** 1234'),
      line('5678', 'USD'),
      line('**** 3344'),
      line('123'),
    ]);
    expect([result.imported, result.failed]).toEqual([6, 2]);
    expect(picked(services, ['account_id'])).toEqual([
      { account_id: czk.id },
      { account_id: czk.id },
      { account_id: uah.id },
      { account_id: uah.id },
      { account_id: black.id },
      { account_id: main.id },
    ]);
    expect(errors(result)).toEqual(['Several accounts end with 3344', 'Account number needs four digits']);
  });

  it('the errors of an account number read the digits before "/"', () => {
    const { services, mono } = setup();
    addAccount(services, { institution_id: mono.id, name: 'CZK', account_number: '4711223344/2010' });
    addAccount(services, { institution_id: mono.id, name: 'Twin', account_number: '9999993344' });
    const result = importInto(services, mono.id, undefined, [HEADER, line('5555553344/0800'), line('12/2010')]);
    expect(errors(result)).toEqual(['Several accounts end with 3344', 'Account number needs four digits']);
  });

  it('an account number no account has fails its row with Account "..." not found, and nothing is created', () => {
    const { services, mono } = setup();
    const result = importInto(services, mono.id, undefined, [HEADER, line('9876543210'), line('**** 9999')]);
    expect([result.imported, result.failed]).toEqual([0, 2]);
    expect(errors(result)).toEqual(['Account "9876543210" not found', 'Account "**** 9999" not found']);
    expect(result).not.toHaveProperty('accountsCreated');
    expect(result).not.toHaveProperty('unknownAccounts');
    expect(services.accounts.list().total).toBe(2);
  });

  it("a step's account comes before a card number, a card number before an account number, an account number before the account of the file", () => {
    const { services, mono, black, main } = setup();
    const third = addAccount(services, { institution_id: mono.id, name: 'Third', account_number: '26204321' });
    card(services, main.id, '4410', { currency: null });
    const header = ['date', 'account', 'card_number', 'account_number', 'original_amount', 'original_currency'];
    const columns = Object.fromEntries(header.map((h) => [h, h === 'account' ? 'account_id' : h]));
    const rows = [
      header,
      ['2026-03-10', String(third.id), '**** 4410', '1234', '1', 'EUR'],
      ['2026-03-11', '', '**** 4410', '1234', '2', 'EUR'],
      ['2026-03-12', '', '', '1234', '3', 'EUR'],
      ['2026-03-13', '', '', '', '4', 'EUR'],
    ];
    const result = unwrap(
      services.transactions.importStatement([stepOf(rows, 'Transactions', columns)], {
        institution_id: mono.id,
        account_id: third.id,
        file_name: 'statement.csv',
      }),
    );
    expect([result.imported, result.failed]).toEqual([4, 0]);
    expect(picked(services, ['account_id'])).toEqual([
      { account_id: third.id },
      { account_id: main.id },
      { account_id: black.id },
      { account_id: third.id },
    ]);
  });
});
