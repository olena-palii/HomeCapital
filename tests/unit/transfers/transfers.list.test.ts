import { describe, it, expect } from 'vitest';
import { unwrap } from '../helpers';
import { addAccount, addRate, addTransfer, received, sent, setup } from './helpers';

/**
 * Three transfers: 100 EUR from Black to White, received two days later with a description; 100 EUR sent from Black
 * in February (ATM); and 30 USD received on Wallet on the last day of 2025.
 */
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

  it('filters by type, by account, institution, and type of account on either side, and by currency of either side', () => {
    const context = listed();
    const { services, black, white, wallet, both, out, incoming } = context;
    const ids = (filter: object) =>
      services.transfers.list({ ...filter, sortBy: 'id', sortOrder: 'asc' }).items.map((row) => row.id);
    expect(ids({ type: ['atm', 'fx'] })).toEqual([out.id, incoming.id]);
    expect(ids({ account_id: [black.id] })).toEqual([both.id, out.id]);
    expect(ids({ account_id: [white.id] })).toEqual([both.id]);
    expect(ids({ account_id: [white.id, wallet.id] })).toEqual([both.id, incoming.id]);
    expect(ids({ account_id: [9999] })).toEqual([]);
    expect(ids({ account_id: [black.id], type: ['atm'] })).toEqual([out.id]);
    // An institution or a type of account matches by the account of either side, as an account does.
    const { mono } = context;
    expect(ids({ institution_id: [mono.id] })).toEqual([both.id, out.id]);
    expect(ids({ institution_id: [0] })).toEqual([incoming.id]);
    expect(ids({ account_type: ['card'] })).toEqual([]);
    expect(ids({ account_type: ['account'], institution_id: [0] })).toEqual([incoming.id]);
    // The filters name one account together: the account White is of Monobank, the account Wallet is not.
    expect(ids({ institution_id: [mono.id], account_id: [white.id, wallet.id] })).toEqual([both.id]);
    expect(ids({ currencies: ['USD'] })).toEqual([incoming.id]);
    expect(ids({ currencies: ['usd', 'EUR'] })).toEqual([both.id, out.id, incoming.id]);
    expect(services.transfers.originalCurrencies()).toEqual(['EUR', 'USD']);
  });

  it('amount_range keeps a transfer whose sent amount or received amount is in it; a one-sided one by its side', () => {
    const { services, both, out, incoming } = listed();
    const ids = (amount_range: { from?: number; to?: number }) =>
      services.transfers.list({ amount_range, sortBy: 'id', sortOrder: 'asc' }).items.map((row) => row.id);
    // Sent 100 and received 98.5; sent 100 only; received 30 only.
    expect(ids({ from: 98, to: 99 })).toEqual([both.id]);
    expect(ids({ from: 100 })).toEqual([both.id, out.id]);
    expect(ids({ to: 50 })).toEqual([incoming.id]);
    expect(ids({ from: 40, to: 90 })).toEqual([]);
  });

  it('with has, amount_range compares only that side', () => {
    const { services, both } = listed();
    const ids = (has: 'outgoing' | 'incoming') =>
      services.transfers
        .list({ has, amount_range: { from: 98, to: 99 }, sortBy: 'id', sortOrder: 'asc' })
        .items.map((row) => row.id);
    // Sent 100 and received 98.5: only what was received is in the range.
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
    // `has` keeps the transfers that have the side, with or without the other one.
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

  it('with a currency a row has each amount converted, and sorting by them follows the converted amounts', () => {
    const { services, both, out, incoming } = listed();
    addRate(services, '2025-12-31', 'USD', 'EUR', 0.5);
    const rows = services.transfers.list({ currency: 'EUR', sortBy: 'received_converted', sortOrder: 'asc' }).items;
    // A row without the amount goes last in either direction.
    expect(rows.map((row) => row.id)).toEqual([incoming.id, both.id, out.id]);
    expect(rows[0]).toMatchObject({ currency: 'EUR', sent_converted: null, received_converted: 15 });
    expect(rows[1]).toMatchObject({ sent_converted: 100, received_converted: 98.5, to_account: 'Monobank - White' });
    const desc = services.transfers.list({ currency: 'EUR', sortBy: 'received_converted', sortOrder: 'desc' }).items;
    expect(desc.map((row) => row.id)).toEqual([both.id, incoming.id, out.id]);
    // Without a default currency the converted columns are not there, and the default order is used.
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
    // Sent on the 10th, received on the 12th: a range that ends on the 11th counts what was sent only.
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
    // In a currency that is not default nothing is converted; the counts stay.
    expect(services.transfers.list({ currency: 'PLN' }).summary).toEqual({
      sent: { totalAmount: 0, currency: 'PLN', unconverted: 2, count: 2 },
      received: { totalAmount: 0, currency: 'PLN', unconverted: 2, count: 2 },
    });
    expect(services.transfers.list().summary).toBeUndefined();
  });
});

describe('TransferService.list with crypto currencies', () => {
  /** The transfers of `listed`, and a purchase on 2026-03-10: 40 EUR sent from Euro of Binance, 44 USDT received on Spot. */
  function withCrypto() {
    const context = listed();
    const { services } = context;
    unwrap(services.cryptoCurrencies.create({ code: 'USDT', name: 'Tether' }));
    const binance = unwrap(services.institutions.create({ name: 'Binance', kind: 'exchange' }));
    const euro = addAccount(services, { institution_id: binance.id, name: 'Euro' });
    const spot = addAccount(services, { institution_id: binance.id, name: 'Spot', type: 'crypto' });
    const bought = addTransfer(services, {
      type: 'crypto',
      ...sent(euro.id, { sent_amount: 40 }),
      ...received(spot.id, { received_amount: 44, received_currency: 'USDT' }),
    });
    return { ...context, bought };
  }

  it('the summary leaves a side in a crypto currency out of the sum, the count, and unconverted', () => {
    const { services } = withCrypto();
    const range = { date_from: '2026-03-01', date_to: '2026-03-31' };
    const { summary } = services.transfers.list({ currency: 'EUR', ...range });
    // Sent in March: 100 EUR and the 40 EUR that bought USDT; received: 98.5 EUR, and no USDT.
    expect(summary?.sent).toMatchObject({ totalAmount: 140, count: 2, unconverted: 0 });
    expect(summary?.received).toMatchObject({ totalAmount: 98.5, count: 1, unconverted: 0 });
    const plain = services.transfers.list({ currency: 'XXX', ...range }).summary;
    expect(plain?.sent).toMatchObject({ count: 2 });
    expect(plain?.received).toMatchObject({ count: 1 });
  });

  it('the currency filter and the currencies of the transfers take a crypto currency', () => {
    const { services, bought } = withCrypto();
    expect(services.transfers.list({ currencies: ['usdt'] }).items.map((row) => row.id)).toEqual([bought.id]);
    expect(services.transfers.originalCurrencies()).toContain('USDT');
  });
});
