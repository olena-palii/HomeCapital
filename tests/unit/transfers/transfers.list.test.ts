import { describe, it, expect } from 'vitest';
import { addRate, addTransfer, received, sent, setup } from './helpers';
import type { Services } from './helpers';
import { linksSetup } from '../transaction-links/helpers';

function listed() {
  const context = setup();
  const { services, black, white, wallet } = context;
  const both = addTransfer(services, {
    ...sent(black.id, { sent_description: 'rent' }),
    ...received(white.id, { received_date: '2026-03-12', received_amount: 98.5, received_description: 'from Black' }),
  });
  const out = addTransfer(services, { ...sent(black.id, { sent_date: '2026-02-01' }), type: 'atm' });
  const incoming = addTransfer(services, {
    ...received(wallet.id, { received_date: '2025-12-31', received_amount: 30, received_currency: 'USD' }),
    type: 'fx',
  });
  return { ...context, both, out, incoming };
}

function idsBy(services: Services, filter: object) {
  return services.transfers.list({ ...filter, sortBy: 'id', sortOrder: 'asc' }).items.map((row) => row.id);
}

describe('TransferService.list', () => {
  it('a row has both sides, its date, and both accounts as text; a side that does not exist is empty', () => {
    const { services, black, both, out, incoming } = listed();
    const rows = services.transfers.list().items;
    expect(rows.map((row) => row.id)).toEqual([both.id, out.id, incoming.id]);
    expect(rows[0]).toMatchObject({
      date: '2026-03-10',
      from_account: 'Monobank - Black',
      to_account: 'Monobank - White',
      sent_amount: 100,
      received_amount: 98.5,
      from: { id: black.id, institution_kind: 'bank' },
    });
    expect(rows[1]).toMatchObject({ from_account: 'Monobank - Black', to: null, received_date: null });
    expect(rows[1].to_account ?? null).toBeNull();
    expect(rows[2]).toMatchObject({ date: '2025-12-31', from: null, sent_amount: null, to_account: 'Cash - Wallet' });
  });

  it('a date range keeps a transfer whose sent date or received date is in it', () => {
    const { services, both, out, incoming } = listed();
    const ids = (date_from: string, date_to: string) =>
      services.transfers.list({ date_from, date_to, sortBy: 'id', sortOrder: 'asc' }).items.map((row) => row.id);
    expect(ids('2026-01-01', '2026-02-28')).toEqual([out.id]);
    expect(ids('2026-03-10', '2026-03-10')).toEqual([both.id]);
    expect(ids('2026-03-11', '2026-03-15')).toEqual([both.id]);
    expect(ids('2026-03-11', '2026-03-11')).toEqual([]);
    expect(ids('2025-01-01', '2025-12-31')).toEqual([incoming.id]);
  });

  it('filters by type, by account on either side, and by currency of either side', () => {
    const { services, black, white, wallet, both, out, incoming } = listed();
    const ids = (filter: object) => idsBy(services, filter);
    expect(ids({ type: ['atm', 'fx'] })).toEqual([out.id, incoming.id]);
    expect(ids({ account_id: [black.id] })).toEqual([both.id, out.id]);
    expect(ids({ account_id: [white.id] })).toEqual([both.id]);
    expect(ids({ account_id: [white.id, wallet.id] })).toEqual([both.id, incoming.id]);
    expect(ids({ account_id: [9999] })).toEqual([]);
    expect(ids({ account_id: [black.id], type: ['atm'] })).toEqual([out.id]);
    expect(ids({ currencies: ['USD'] })).toEqual([incoming.id]);
    expect(ids({ currencies: ['usd', 'EUR'] })).toEqual([both.id, out.id, incoming.id]);
    expect(services.transfers.originalCurrencies()).toEqual(['EUR', 'USD']);
  });

  it('an institution matches by the account of either side, as an account does', () => {
    const { services, mono, both, out, incoming } = listed();
    expect(idsBy(services, { institution_id: [mono.id] })).toEqual([both.id, out.id]);
    expect(idsBy(services, { institution_id: [0] })).toEqual([incoming.id]);
  });

  it('an institution and accounts filter together: White is of Monobank and Wallet is not', () => {
    const { services, mono, white, wallet, both } = listed();
    expect(idsBy(services, { institution_id: [mono.id], account_id: [white.id, wallet.id] })).toEqual([both.id]);
  });

  it('amount_range keeps a transfer whose sent amount or received amount is in it; a one-sided one by its side', () => {
    const { services, both, out, incoming } = listed();
    const ids = (amount_range: { from?: number; to?: number }) =>
      services.transfers.list({ amount_range, sortBy: 'id', sortOrder: 'asc' }).items.map((row) => row.id);
    expect(ids({ from: 98, to: 99 })).toEqual([both.id]);
    expect(ids({ from: 100 })).toEqual([both.id, out.id]);
    expect(ids({ to: 50 })).toEqual([incoming.id]);
    expect(ids({ from: 40, to: 90 })).toEqual([]);
  });

  it('with has, amount_range compares only that side: of 100 sent and 98.5 received, only 98.5 is in 98 to 99', () => {
    const { services, both } = listed();
    const ids = (has: 'outgoing' | 'incoming') =>
      services.transfers
        .list({ has, amount_range: { from: 98, to: 99 }, sortBy: 'id', sortOrder: 'asc' })
        .items.map((row) => row.id);
    expect(ids('outgoing')).toEqual([]);
    expect(ids('incoming')).toEqual([both.id]);
  });

  it('options of account_id are the accounts of every transfer, on either side, each once', () => {
    const { services, black, white, wallet } = listed();
    expect(services.transfers.options('account_id').sort()).toEqual([black.id, white.id, wallet.id].map(String).sort());
    expect(services.transfers.options('type')).toEqual([]);
  });

  it('sides both gives the transfers with two sides, sides one those with one', () => {
    const { services, both, out, incoming } = listed();
    const ids = (sides: 'both' | 'one') =>
      services.transfers.list({ sides, sortBy: 'id', sortOrder: 'asc' }).items.map((row) => row.id);
    expect(ids('both')).toEqual([both.id]);
    expect(ids('one')).toEqual([out.id, incoming.id]);
  });

  it('has keeps the transfers that have the side, with or without the other one', () => {
    const { services, both, out, incoming } = listed();
    const having = (has: 'outgoing' | 'incoming', sides?: 'one') =>
      services.transfers.list({ has, sides, sortBy: 'id', sortOrder: 'asc' }).items.map((row) => row.id);
    expect(having('outgoing')).toEqual([both.id, out.id]);
    expect(having('incoming')).toEqual([both.id, incoming.id]);
    expect(having('incoming', 'one')).toEqual([incoming.id]);
  });

  it('search finds by the dates, the amounts, and the descriptions of both sides', () => {
    const { services, both, out, incoming } = listed();
    const ids = (search: string) => services.transfers.list({ search }).items.map((row) => row.id);
    expect(ids('2026-02')).toEqual([out.id]);
    expect(ids('2026-03-12')).toEqual([both.id]);
    expect(ids('30')).toEqual([incoming.id]);
    expect(ids('98.5')).toEqual([both.id]);
    expect(ids('ren')).toEqual([both.id]);
    expect(ids('from bla')).toEqual([both.id]);
  });

  it('with a currency a row has each amount converted, sorted by them with a row without the amount last', () => {
    const { services, both, out, incoming } = listed();
    addRate(services, '2025-12-31', 'USD', 'EUR', 0.5);
    const rows = services.transfers.list({ currency: 'EUR', sortBy: 'received_converted', sortOrder: 'asc' }).items;
    expect(rows.map((row) => row.id)).toEqual([incoming.id, both.id, out.id]);
    expect(rows[0]).toMatchObject({ currency: 'EUR', sent_converted: null, received_converted: 15 });
    expect(rows[1]).toMatchObject({ sent_converted: 100, received_converted: 98.5, to_account: 'Monobank - White' });
    const desc = services.transfers.list({ currency: 'EUR', sortBy: 'received_converted', sortOrder: 'desc' }).items;
    expect(desc.map((row) => row.id)).toEqual([both.id, incoming.id, out.id]);
  });

  it('without a default currency the converted columns are not there, and the default order is used', () => {
    const { services, both, out, incoming } = listed();
    addRate(services, '2025-12-31', 'USD', 'EUR', 0.5);
    const plain = services.transfers.list({ currency: 'PLN', sortBy: 'received_converted' }).items;
    expect(plain.map((row) => row.id)).toEqual([both.id, out.id, incoming.id]);
    expect(plain[0].sent_converted).toBeUndefined();
  });

  it('the summary totals what was sent and what was received in the date range, each by its own date', () => {
    const { services } = listed();
    addRate(services, '2025-12-31', 'USD', 'EUR', 0.5);
    expect(services.transfers.list({ currency: 'EUR' }).summary).toEqual({
      sent: { totalAmount: 200, currency: 'EUR', unconverted: 0, count: 2 },
      received: { totalAmount: 113.5, currency: 'EUR', unconverted: 0, count: 2 },
    });
  });

  it('a date range that ends between the sent date and the received date counts what was sent only', () => {
    const { services } = listed();
    addRate(services, '2025-12-31', 'USD', 'EUR', 0.5);
    expect(
      services.transfers.list({ currency: 'EUR', date_from: '2026-03-01', date_to: '2026-03-11' }).summary,
    ).toEqual({
      sent: { totalAmount: 100, currency: 'EUR', unconverted: 0, count: 1 },
      received: { totalAmount: 0, currency: 'EUR', unconverted: 0, count: 0 },
    });
    expect(services.transfers.list({ currency: 'EUR', date_from: '2026-03-11' }).summary).toMatchObject({
      sent: { totalAmount: 0, count: 0 },
      received: { totalAmount: 98.5, count: 1 },
    });
    expect(services.transfers.list({ currency: 'EUR', type: ['atm'] }).summary).toMatchObject({
      sent: { totalAmount: 100, count: 1 },
      received: { totalAmount: 0, count: 0 },
    });
  });

  it('in a currency that is not default nothing is converted; the counts stay', () => {
    const { services } = listed();
    addRate(services, '2025-12-31', 'USD', 'EUR', 0.5);
    expect(services.transfers.list({ currency: 'PLN' }).summary).toEqual({
      sent: { totalAmount: 0, currency: 'PLN', unconverted: 2, count: 2 },
      received: { totalAmount: 0, currency: 'PLN', unconverted: 2, count: 2 },
    });
    expect(services.transfers.list().summary).toBeUndefined();
  });
});

describe('TransferService.list by the transactions of its sides', () => {
  it('a transfer with a linked side is linked', () => {
    const { services, main, link } = linksSetup();
    const linked = link('Money back', 'transfers', { received_amount: 12 });
    const typed = addTransfer(services, { ...sent(main.id), received_amount: null });
    const ids = (transaction: boolean) => services.transfers.list({ transaction }).items.map((item) => item.id);

    expect(ids(true)).toEqual([linked.id]);
    expect(ids(false)).toEqual([typed.id]);
  });
});

describe('TransferService.list in the order of the transactions', () => {
  it('transfers of one date follow the order of their transactions by default, newest statement row first', () => {
    const { services, link } = linksSetup();
    const back = link('Money back', 'transfers', { received_amount: 12 });
    const salary = link('Salary', 'transfers', { received_amount: 800 });
    const ids = (options = {}) => services.transfers.list(options).items.map((item) => item.id);

    expect(ids({ currency: 'EUR' })).toEqual([salary.id, back.id]);
  });
});
