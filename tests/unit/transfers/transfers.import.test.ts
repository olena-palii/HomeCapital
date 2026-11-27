import { describe, it, expect } from 'vitest';
import { unwrap } from '../helpers';
import {
  COLUMNS,
  IMPORT_COLUMNS,
  addAccount,
  addBank,
  addTransfer,
  newServices,
  received,
  sent,
  setup,
} from './helpers';
import { sidesOf } from './helpers';

const FROM = ['from_institution', 'from_account', 'sent_date', 'sent_amount', 'sent_currency'];
const TO = ['to_institution', 'to_account', 'to_last_four', 'received_date', 'received_amount', 'received_currency'];
/** The cells of an outgoing side: 100 EUR sent on 2026-03-10 from the account these cells name. */
const from = (institution = '', account = '') => [institution, account, '2026-03-10', '100', 'EUR'];
/** The cells of an incoming side: 100 EUR received on 2026-03-10 on the account these cells name. */
const to = (institution = '', account = '', digits = '') => [institution, account, digits, '2026-03-10', '100', 'EUR'];
const NO_FROM = ['', '', '', '', ''];
const NO_TO = ['', '', '', '', '', ''];
const file = (...rows: string[][]) => [[...FROM, ...TO], ...rows];
/** The error of each failed row. */
const errors = (result: { failedRows: string[][] }) =>
  result.failedRows.slice(1).map((cells) => cells[cells.length - 1]);

describe('TransferService.import', () => {
  it('an exported file imports back into an empty table as the same transfers', () => {
    const { services, mono, black, wallet } = setup();
    const card = addAccount(services, { institution_id: mono.id, name: 'Black', type: 'card', last_four: '2234' });
    addTransfer(services, { ...sent(black.id, { sent_description: 'rent' }), ...received(card.id) });
    addTransfer(services, { ...sent(card.id, { sent_date: '2026-02-01' }), type: 'atm' });
    addTransfer(services, {
      ...sent(wallet.id),
      ...received(wallet.id, { received_date: '2026-03-11', received_amount: 2500, received_currency: 'CZK' }),
      type: 'fx',
    });
    addTransfer(services, received(black.id, { received_description: 'salary' }));
    // In an order that does not depend on the ids.
    const values = () =>
      services.transfers
        .list()
        .items.map((row) => JSON.stringify(sidesOf(row)))
        .sort();
    const before = values();
    const exported = unwrap(services.transfers.export({}, COLUMNS));
    unwrap(services.transfers.batchDelete({}));
    const result = services.transfers.import(exported);
    expect([result.imported, result.failed, result.created]).toEqual([4, 0, {}]);
    expect(values()).toEqual(before);
    expect(services.transfers.list().items[0].origin).toBe('imported');
  });

  it('an exported crypto transfer imports back as the same transfer', () => {
    const services = newServices();
    unwrap(services.cryptoCurrencies.create({ code: 'BTC', name: 'Bitcoin' }));
    const binance = unwrap(services.institutions.create({ name: 'Binance', kind: 'exchange' }));
    const euro = addAccount(services, { institution_id: binance.id, name: 'Euro' });
    const spot = addAccount(services, { institution_id: binance.id, name: 'Spot', type: 'crypto' });
    addTransfer(services, {
      type: 'crypto',
      ...sent(euro.id, { sent_amount: 970.25 }),
      ...received(spot.id, { received_amount: 0.01234567, received_currency: 'BTC' }),
    });
    const before = sidesOf(services.transfers.list().items[0]);
    const exported = unwrap(services.transfers.export({}, COLUMNS));
    const cells = Object.fromEntries(exported[0].map((column, i) => [column, exported[1][i]]));
    expect(cells).toMatchObject({
      type: 'crypto',
      to_account_type: 'Crypto',
      to_account: 'Spot',
      received_amount: '0.01234567',
      received_currency: 'BTC',
    });
    unwrap(services.transfers.batchDelete({}));
    const result = services.transfers.import(exported);
    expect([result.imported, result.failed]).toEqual([1, 0]);
    expect(sidesOf(services.transfers.list().items[0])).toEqual(before);
  });

  it('a row has a side when any cell of that side is not blank, and the side then needs its account and values', () => {
    const { services, black } = setup();
    const result = services.transfers.import(
      file(
        [...from('Monobank', 'Black'), ...NO_TO],
        [...NO_FROM, ...to('', 'Wallet')],
        [...NO_FROM, ...NO_TO],
        [...NO_FROM, '', '', '', '', '55', ''],
        ['', 'Black', '2026-03-10', '', '', ...NO_TO],
      ),
    );
    expect([result.imported, result.failed]).toEqual([2, 3]);
    expect(errors(result)).toEqual([
      'A transfer needs at least one side',
      'To account is required; Received date is required; Received currency is required',
      'Sent amount is required; Sent currency is required',
    ]);
    const rows = services.transfers.list({ sortBy: 'id', sortOrder: 'asc' }).items;
    expect(rows[0]).toMatchObject({ ...sent(black.id), incoming_id: null });
    expect(rows[1]).toMatchObject({ outgoing_id: null, received_amount: 100 });
  });

  it('a row finds the account of each side by any part that names one stored account', () => {
    const { services, mono, black, white, wallet } = setup();
    const card = addAccount(services, { institution_id: mono.id, name: 'Gold', type: 'card', last_four: '2234' });
    const result = services.transfers.import(
      file(
        [...from('monobank', 'black'), ...to('', ' WHITE ')],
        [...from('', 'Wallet'), ...NO_TO],
        [...NO_FROM, ...to('', '', '5375 4141 0000 2234')],
      ),
    );
    expect([result.imported, result.failed]).toEqual([3, 0]);
    const sides = services.transfers
      .list({ sortBy: 'id', sortOrder: 'asc' })
      .items.map((transfer) => [transfer.from_account_id, transfer.to_account_id]);
    expect(sides).toEqual([
      [black.id, white.id],
      [wallet.id, null],
      [null, card.id],
    ]);
  });

  it('a side that names no account, or several, fails the row with the message of its role, each side with its own, and nothing is added', () => {
    const { services } = setup();
    const privat = addBank(services, 'Privatbank');
    addAccount(services, { institution_id: privat.id, name: 'Black' });
    const accounts = services.accounts.list().total;
    const result = services.transfers.import(
      file(
        [...from('Monobank', 'Blak'), ...NO_TO],
        [...from('', 'White'), ...to('', 'Black')],
        [...from('Revolut', ''), ...to('Monobank', 'Gold', '1111')],
      ),
    );
    expect([result.imported, result.failed]).toEqual([0, 3]);
    expect(errors(result)).toEqual([
      "Couldn't find the from account by institution=Monobank, name=Blak",
      'Several to accounts match name=Black',
      "Couldn't find the from account by institution=Revolut; Couldn't find the to account by institution=Monobank, name=Gold, last 4 digits=1111",
    ]);
    expect(services.accounts.list().total).toBe(accounts);
    expect(services.institutions.list({ search: 'Revolut' }).total).toBe(0);
  });

  it('a row already stored is a duplicate, also when it names its accounts by other parts; identical rows of one file are counted', () => {
    const { services } = setup();
    const first = services.transfers.import(
      file([...from('Monobank', 'Black'), ...to('Monobank', 'White')], [...from('', 'Wallet'), ...NO_TO]),
    );
    expect([first.imported, first.duplicates]).toEqual([2, 0]);
    const again = services.transfers.import(
      file([...from('', 'black'), ...to('', 'white')], [...from('Cash', 'wallet'), ...NO_TO]),
    );
    expect([again.imported, again.duplicates, again.failed]).toEqual([0, 2, 0]);
    const wallet = [...from('', 'Wallet'), ...NO_TO];
    const twice = services.transfers.import(file(wallet, wallet, wallet));
    expect([twice.imported, twice.duplicates]).toEqual([2, 1]);
    // The other direction is another transfer, and so is the same money received only.
    const reversed = services.transfers.import(
      file([...from('', 'White'), ...to('', 'Black')], [...NO_FROM, ...to('', 'Wallet')]),
    );
    expect([reversed.imported, reversed.duplicates]).toEqual([2, 0]);
  });

  it('a row with one side is a duplicate of that side of a stored transfer, whatever its other side and its type', () => {
    const { services, wallet } = setup();
    const statement = file([...from('Monobank', 'Black'), ...NO_TO]);
    expect(services.transfers.import(statement).imported).toBe(1);
    const [outgoing] = services.transfers.list().items;
    // Linked with what was received, the stored transfer has two sides.
    const incoming = addTransfer(services, received(wallet.id));
    unwrap(services.transfers.merge(outgoing.id, incoming.id));
    const again = services.transfers.import(statement);
    expect([again.imported, again.duplicates]).toEqual([0, 1]);
    expect(services.transfers.list().total).toBe(1);
    // Each stored side is counted once: a second identical row is another transfer.
    const twice = services.transfers.import(file(statement[1], statement[1]));
    expect([twice.imported, twice.duplicates]).toEqual([1, 1]);
    // A row with both sides is still compared as a whole.
    const whole = services.transfers.import(file([...from('Monobank', 'Black'), ...to('', 'White')]));
    expect([whole.imported, whole.duplicates]).toEqual([1, 0]);
  });

  it('a row keeps the rules of a transfer: the currency of an account with one, the dates, and the type', () => {
    const { services, mono } = setup();
    addAccount(services, { institution_id: mono.id, name: 'Koruna', currency: 'CZK' });
    const koruna = (date: string, amount: string, currency: string) => ['', 'Koruna', '', date, amount, currency];
    const result = services.transfers.import([
      [...FROM, ...TO, 'type'],
      [...from('', 'Black'), ...koruna('2026-03-12', '2500', 'czk'), 'FX'],
      [...from('', 'Black'), ...koruna('2026-03-10', '100', 'EUR'), ''],
      [...from('', 'Black'), ...koruna('2026-03-09', '2500', 'CZK'), ''],
      [...from('', 'Black'), ...NO_TO, 'wire'],
    ]);
    expect([result.imported, result.failed]).toEqual([1, 3]);
    expect(errors(result)).toEqual([
      'CZK Account is selected',
      'Received date cannot be before the sent date',
      'Invalid type: wire. Expected format: transfer | atm | fx | crypto',
    ]);
    // A row without a type is an FX for two currencies; one that names the wrong type fails.
    const typed = services.transfers.import([
      [...FROM, ...TO, 'type'],
      [...from('', 'Black'), ...koruna('2026-03-11', '2600', 'CZK'), ''],
      [...from('', 'Black'), ...koruna('2026-03-11', '2700', 'CZK'), 'transfer'],
      [...from('', 'Black'), ...to('', 'White'), 'fx'],
    ]);
    expect([typed.imported, typed.failed]).toEqual([1, 2]);
    expect(errors(typed)).toEqual([
      'A transfer between two currencies is an FX',
      'An FX transfer needs two currencies',
    ]);
    expect(services.transfers.list({ search: '2600' }).items[0].type).toBe('fx');
    expect(services.transfers.list({ search: '2500' }).items[0]).toMatchObject({
      type: 'fx',
      sent_date: '2026-03-10',
      received_date: '2026-03-12',
      received_amount: 2500,
      received_currency: 'CZK',
    });
  });

  it('a row of a statement gives one side: the side of its direction, or of the sign of its amount', () => {
    const { services, black } = setup();
    const header = ['date', 'amount', 'amount_currency', 'description', 'institution', 'account', 'direction'];
    const row = (amount: string, direction = '', description = '') => [
      '2026-03-10',
      amount,
      'EUR',
      description,
      'Monobank',
      'Black',
      direction,
    ];
    const result = services.transfers.import([
      header,
      row('-250.50', '', 'card payment'),
      row('1200', '', 'salary'),
      row('\u2212 30'),
      // With a direction the sign says nothing: it is dropped.
      row('-75', 'Incoming'),
      row('40', 'outgoing'),
      row('-15', ' OUTGOING '),
    ]);
    expect([result.imported, result.failed]).toEqual([6, 0]);
    const rows = services.transfers.list({ sortBy: 'id', sortOrder: 'asc' }).items;
    expect(rows.map((item) => [item.sent_amount, item.received_amount])).toEqual([
      [250.5, null],
      [null, 1200],
      [30, null],
      [null, 75],
      [40, null],
      [15, null],
    ]);
    expect(rows[0]).toMatchObject({
      type: 'transfer',
      from_account_id: black.id,
      sent_date: '2026-03-10',
      sent_currency: 'EUR',
      sent_description: 'card payment',
      incoming_id: null,
    });
    expect(rows[1]).toMatchObject({
      to_account_id: black.id,
      received_date: '2026-03-10',
      received_currency: 'EUR',
      received_description: 'salary',
      outgoing_id: null,
    });
  });

  it('a row of a statement keeps the rules: its direction is one of two, and its side needs its values', () => {
    const { services } = setup();
    const header = ['date', 'amount', 'amount_currency', 'account', 'direction'];
    const result = services.transfers.import([
      header,
      ['2026-03-10', '100', 'EUR', 'Black', 'sideways'],
      // An amount of nothing is of money that left, and no amount at all.
      ['2026-03-10', '0', 'EUR', 'Black', ''],
      ['2026-03-10', '', 'EUR', 'Black', 'incoming'],
      ['2026-03-10', '100', 'EUR', 'Blak', ''],
      // A direction alone gives no side.
      ['', '', '', '', 'incoming'],
    ]);
    expect([result.imported, result.failed]).toEqual([0, 5]);
    expect(errors(result)).toEqual([
      'Invalid direction: sideways. Expected format: outgoing | incoming',
      'Sent amount must be greater than 0',
      'Received amount is required',
      "Couldn't find the to account by name=Blak",
      'A transfer needs at least one side',
    ]);
    expect(result.failedRows[0]).toEqual([...header, 'Error']);
    expect(result.failedRows[1]).toEqual(['2026-03-10', '100', 'EUR', 'Black', 'sideways', expect.any(String)]);
  });

  it('the columns of no side and the columns of a side may stand in one row', () => {
    const { services, black, wallet } = setup();
    // A withdrawal of a statement, with the cash it gave named by its own columns.
    const result = services.transfers.import([
      [
        'date',
        'amount',
        'amount_currency',
        'account',
        'type',
        'to_account',
        'received_date',
        'received_amount',
        'received_currency',
      ],
      ['2026-03-10', '-200', 'EUR', 'Black', 'atm', 'Wallet', '2026-03-10', '200', 'EUR'],
    ]);
    expect([result.imported, result.failed]).toEqual([1, 0]);
    expect(services.transfers.list().items[0]).toMatchObject({
      type: 'atm',
      from_account_id: black.id,
      sent_amount: 200,
      to_account_id: wallet.id,
      received_amount: 200,
    });
  });

  it('a side without a date of its own takes the date of no side, else the date of the other side', () => {
    const { services } = setup();
    const header = ['date', 'from_account', 'sent_amount', 'sent_currency', 'sent_date'];
    const other = ['to_account', 'received_amount', 'received_currency', 'received_date'];
    const out = (date = '') => ['Black', '100', 'EUR', date];
    const into = (date = '') => ['White', '100', 'EUR', date];
    const result = services.transfers.import([
      [...header, ...other],
      // One date for the whole row, as a statement of a crypto exchange has.
      ['2026-02-10', ...out(), ...into()],
      ['', ...out('2026-02-11'), ...into()],
      ['', ...out(), ...into('2026-02-12')],
      // A date of its own stands.
      ['2026-02-13', ...out(), ...into('2026-02-15')],
      ['', ...out('2026-02-16'), ...into('2026-02-17')],
      // A side the row does not have takes no date: the row keeps one side.
      ['2026-02-18', '', '', '', '', ...into()],
      ['', ...out('2026-02-19'), '', '', '', ''],
    ]);
    expect(errors(result)).toEqual([]);
    expect(result.imported).toBe(7);
    const rows = services.transfers.list({ sortBy: 'id', sortOrder: 'asc' }).items;
    expect(rows.map((item) => [item.sent_date, item.received_date])).toEqual([
      ['2026-02-10', '2026-02-10'],
      ['2026-02-11', '2026-02-11'],
      ['2026-02-12', '2026-02-12'],
      ['2026-02-13', '2026-02-15'],
      ['2026-02-16', '2026-02-17'],
      [null, '2026-02-18'],
      ['2026-02-19', null],
    ]);
  });

  it('a side without a description of its own takes the description of no side', () => {
    const { services } = setup();
    const header = ['description', 'from_account', 'sent_date', 'sent_amount', 'sent_currency', 'sent_description'];
    const other = ['to_account', 'received_date', 'received_amount', 'received_currency', 'received_description'];
    const out = (description = '') => ['Black', '2026-02-10', '100', 'EUR', description];
    const into = (description = '') => ['White', '2026-02-10', '100', 'EUR', description];
    const NONE = ['', '', '', '', ''];
    const result = services.transfers.import([
      [...header, ...other],
      // One description for the whole row, as a statement of a crypto exchange has.
      ['Buy', ...out(), ...into()],
      // A description of its own stands, and is not taken by the other side.
      ['Buy', ...out('Card'), ...into()],
      ['', ...out('Card'), ...into()],
      // A side the row does not have takes no description: the row keeps one side.
      ['Top up', ...NONE, ...into()],
      // A description alone names no side.
      ['Note', ...NONE, ...NONE],
    ]);
    expect(errors(result)).toEqual(['A transfer needs at least one side']);
    expect(result.imported).toBe(4);
    const rows = services.transfers.list({ sortBy: 'id', sortOrder: 'asc' }).items;
    expect(rows.map((item) => [item.sent_description, item.received_description])).toEqual([
      ['Buy', 'Buy'],
      ['Card', 'Buy'],
      ['Card', null],
      [null, 'Top up'],
    ]);
    expect(rows[3].outgoing_id).toBeNull();
  });

  it('a row with no date at all fails for each side it has', () => {
    const { services } = setup();
    const result = services.transfers.import([
      ['from_account', 'sent_amount', 'sent_currency', 'to_account', 'received_amount', 'received_currency'],
      ['Black', '100', 'EUR', 'White', '100', 'EUR'],
    ]);
    expect(errors(result)).toEqual(['Sent date is required; Received date is required']);
  });

  it('with columns given, a column of an account left out of them is not read', () => {
    const { services, wallet } = setup();
    const columns = Object.fromEntries(FROM.map((column) => [column, column]));
    const result = services.transfers.import(file([...from('', 'Wallet'), ...to('Nowhere', 'Nothing')]), { columns });
    expect([result.imported, result.failed]).toEqual([1, 0]);
    expect(services.transfers.list().items[0]).toMatchObject({ from_account_id: wallet.id, to_account_id: null });
  });

  it('the import fields are the exported columns except the converted ones, all optional', () => {
    const { importFields, exportColumns, batchFields } = newServices().transfers.describe();
    expect(importFields).toEqual({ required: [], optional: IMPORT_COLUMNS });
    expect(exportColumns).toEqual(COLUMNS);
    expect(batchFields).toEqual(['type', 'from_account_id', 'to_account_id']);
  });
});
