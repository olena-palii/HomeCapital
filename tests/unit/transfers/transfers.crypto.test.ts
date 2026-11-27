import { describe, it, expect } from 'vitest';
import { unwrap } from '../helpers';
import { addAccount, addBank, addRate, addTransfer, issuesOf, newServices, received, sent, sidesOf } from './helpers';

/**
 * Services with the crypto currencies USDT and BTC, the exchange Binance with its accounts Euro (money), Spot and
 * Earn (crypto), the exchange Bybit with its accounts Cash (money) and Wallet (crypto), and the account Black of
 * the bank Monobank.
 */
function setup() {
  const services = newServices();
  for (const [code, name] of [
    ['USDT', 'Tether'],
    ['BTC', 'Bitcoin'],
  ])
    unwrap(services.cryptoCurrencies.create({ code, name }));
  const binance = unwrap(services.institutions.create({ name: 'Binance', kind: 'exchange' }));
  const bybit = unwrap(services.institutions.create({ name: 'Bybit', kind: 'exchange' }));
  const mono = addBank(services, 'Monobank');
  const euro = addAccount(services, { institution_id: binance.id, name: 'Euro' });
  const spot = addAccount(services, { institution_id: binance.id, name: 'Spot', type: 'crypto' });
  const earn = addAccount(services, { institution_id: binance.id, name: 'Earn', type: 'crypto' });
  const bybitCash = addAccount(services, { institution_id: bybit.id, name: 'Cash' });
  const wallet = addAccount(services, { institution_id: bybit.id, name: 'Wallet', type: 'crypto' });
  const black = addAccount(services, { institution_id: mono.id, name: 'Black' });
  return { services, euro, spot, earn, bybitCash, wallet, black };
}

/** What was sent in a crypto currency: by default 100 USDT on 2026-03-10. */
const sentCrypto = (accountId: number, values: Record<string, unknown> = {}) =>
  sent(accountId, { sent_currency: 'USDT', ...values });

/** What was received in a crypto currency: by default 100 USDT on 2026-03-10. */
const receivedCrypto = (accountId: number, values: Record<string, unknown> = {}) =>
  received(accountId, { received_currency: 'USDT', ...values });

describe('TransferService: a crypto transfer', () => {
  it('adds a purchase: money sent from an account of an exchange, a crypto currency received on its crypto account', () => {
    const { services, euro, spot } = setup();
    const bought = addTransfer(services, {
      type: 'crypto',
      ...sent(euro.id, { sent_amount: 95 }),
      ...receivedCrypto(spot.id, { received_amount: 102.5 }),
    });
    expect(sidesOf(bought)).toEqual({
      type: 'crypto',
      from_account_id: euro.id,
      sent_date: '2026-03-10',
      sent_amount: 95,
      sent_currency: 'EUR',
      sent_description: null,
      to_account_id: spot.id,
      received_date: '2026-03-10',
      received_amount: 102.5,
      received_currency: 'USDT',
      received_description: null,
    });
    expect(services.transfers.get(bought.id)).toEqual(bought);
  });

  it('adds a sale: a crypto currency sent from a crypto account, money received on an account of its exchange', () => {
    const { services, euro, spot } = setup();
    const sold = addTransfer(services, {
      type: 'crypto',
      ...sentCrypto(spot.id),
      ...received(euro.id, { received_amount: 93 }),
    });
    expect(sidesOf(sold)).toMatchObject({ type: 'crypto', sent_currency: 'USDT', received_currency: 'EUR' });
  });

  it('a side on a crypto account takes a crypto currency only', () => {
    const { services, euro, spot } = setup();
    expect(
      issuesOf(
        services.transfers.create({
          type: 'crypto',
          ...sent(euro.id),
          ...received(spot.id, { received_currency: 'EUR' }),
        }),
      ),
    ).toEqual([['received_currency', 'Binance - Spot takes a crypto currency']]);
    expect(
      issuesOf(
        services.transfers.create({
          type: 'crypto',
          ...sent(euro.id),
          ...received(spot.id, { received_currency: 'SOL' }),
        }),
      ),
    ).toEqual([['received_currency', 'Binance - Spot takes a crypto currency']]);
  });

  it('a side on an account of money takes a currency of the catalog only', () => {
    const { services, euro, spot } = setup();
    expect(
      issuesOf(
        services.transfers.create({
          type: 'crypto',
          ...sent(euro.id, { sent_currency: 'USDT' }),
          ...receivedCrypto(spot.id),
        }),
      ),
    ).toEqual([['sent_currency', 'USDT is a crypto currency']]);
    expect(issuesOf(services.transfers.create(sent(euro.id, { sent_currency: 'BTC' })))).toEqual([
      ['sent_currency', 'BTC is a crypto currency'],
    ]);
  });
});

describe('TransferService: the pair of a crypto transfer', () => {
  it('needs both sides, and a side on a crypto account', () => {
    const { services, euro, spot, bybitCash } = setup();
    expect(issuesOf(services.transfers.create({ type: 'crypto', ...sent(euro.id) }))).toEqual([
      [undefined, 'A crypto transfer needs both sides'],
    ]);
    expect(issuesOf(services.transfers.create({ type: 'crypto', ...receivedCrypto(spot.id) }))).toEqual([
      [undefined, 'A crypto transfer needs both sides'],
    ]);
    expect(
      issuesOf(services.transfers.create({ type: 'crypto', ...sent(euro.id), ...received(bybitCash.id) })),
    ).toEqual([['to_account_id', 'A crypto transfer needs a crypto account']]);
  });

  it('a crypto account trades with an account of its exchange only', () => {
    const { services, spot, bybitCash, black } = setup();
    const message = 'Both accounts must be on the same crypto exchange';
    expect(
      issuesOf(services.transfers.create({ type: 'crypto', ...sent(bybitCash.id), ...receivedCrypto(spot.id) })),
    ).toEqual([['to_account_id', message]]);
    expect(
      issuesOf(services.transfers.create({ type: 'crypto', ...sentCrypto(spot.id), ...received(black.id) })),
    ).toEqual([['to_account_id', message]]);
  });

  it('one crypto account on both sides is a swap of two crypto currencies', () => {
    const { services, spot } = setup();
    const swap = addTransfer(services, {
      type: 'crypto',
      ...sentCrypto(spot.id, { sent_currency: 'BTC', sent_amount: 0.001 }),
      ...receivedCrypto(spot.id, { received_amount: 97.5 }),
    });
    expect(sidesOf(swap)).toMatchObject({ type: 'crypto', sent_currency: 'BTC', received_currency: 'USDT' });
    expect(
      issuesOf(services.transfers.create({ type: 'crypto', ...sentCrypto(spot.id), ...receivedCrypto(spot.id) })),
    ).toEqual([['to_account_id', 'From and to accounts are the same']]);
  });

  it('two crypto accounts of two institutions move one crypto currency', () => {
    const { services, spot, wallet } = setup();
    const moved = addTransfer(services, {
      type: 'crypto',
      ...sentCrypto(spot.id),
      ...receivedCrypto(wallet.id, { received_amount: 99 }),
    });
    expect(sidesOf(moved)).toMatchObject({ type: 'crypto', sent_amount: 100, received_amount: 99 });
    expect(
      issuesOf(
        services.transfers.create({
          type: 'crypto',
          ...sentCrypto(spot.id),
          ...receivedCrypto(wallet.id, { received_currency: 'BTC', received_amount: 0.001 }),
        }),
      ),
    ).toEqual([['to_account_id', 'A transfer between exchanges must be in one crypto currency']]);
  });

  it('two crypto accounts of one exchange do not swap between them', () => {
    const { services, spot, earn } = setup();
    expect(
      issuesOf(
        services.transfers.create({
          type: 'crypto',
          ...sentCrypto(spot.id),
          ...receivedCrypto(earn.id, { received_currency: 'BTC', received_amount: 0.001 }),
        }),
      ),
    ).toEqual([['to_account_id', 'A transfer between crypto accounts must be in one crypto currency']]);
  });

  it('two crypto accounts of one exchange move one crypto currency', () => {
    const { services, spot, earn } = setup();
    const moved = addTransfer(services, { type: 'crypto', ...sentCrypto(spot.id), ...receivedCrypto(earn.id) });
    expect(sidesOf(moved)).toMatchObject({ type: 'crypto', from_account_id: spot.id, to_account_id: earn.id });
  });

  it.each(['transfer', 'atm', 'fx'])('a crypto account is on no transfer of the type %s', (type) => {
    const { services, euro, spot } = setup();
    expect(issuesOf(services.transfers.create({ type, ...sent(euro.id), ...receivedCrypto(spot.id) }))).toContainEqual([
      'to_account_id',
      'A crypto account needs a Crypto transfer',
    ]);
    expect(issuesOf(services.transfers.create({ type, ...sentCrypto(spot.id) }))).toContainEqual([
      'from_account_id',
      'A crypto account needs a Crypto transfer',
    ]);
  });

  it('a transfer whose type is not given is a crypto transfer when a side is on a crypto account', () => {
    const { services, euro, spot } = setup();
    expect(addTransfer(services, { ...sent(euro.id), ...receivedCrypto(spot.id) }).type).toBe('crypto');
    const header = [
      ...['from_institution', 'from_account', 'sent_date', 'sent_amount', 'sent_currency'],
      ...['to_institution', 'to_account', 'received_date', 'received_amount', 'received_currency'],
    ];
    const result = services.transfers.import([
      header,
      ['Binance', 'Spot', '2026-03-11', '50', 'USDT', 'Binance', 'Euro', '2026-03-11', '46', 'EUR'],
    ]);
    expect([result.imported, result.failed]).toEqual([1, 0]);
    expect(
      services.transfers.list({ date_from: '2026-03-11', date_to: '2026-03-11' }).items.map((t) => t.type),
    ).toEqual(['crypto']);
  });

  it('a crypto transfer is not split, and a bulk update that would break its rules keeps it', () => {
    const { services, euro, spot, black } = setup();
    const bought = addTransfer(services, { type: 'crypto', ...sent(euro.id), ...receivedCrypto(spot.id) });
    expect(issuesOf(services.transfers.split(bought.id))).toEqual([[undefined, 'A crypto transfer cannot be split']]);
    expect(unwrap(services.transfers.batchUpdate([bought.id], { type: 'transfer' }))).toEqual({
      updated: 0,
      rejected: 1,
    });
    expect(unwrap(services.transfers.batchUpdate([bought.id], { from_account_id: black.id }))).toEqual({
      updated: 0,
      rejected: 1,
    });
    expect(services.transfers.get(bought.id)).toEqual(bought);
  });
});

describe('TransferService: a side in a crypto currency is not converted', () => {
  it('has no converted amount and no rate match in a list of a default currency', () => {
    const { services, euro, spot } = setup();
    addRate(services, '2026-03-10', 'EUR', 'USD', 2);
    addTransfer(services, { type: 'crypto', ...sent(euro.id), ...receivedCrypto(spot.id) });
    const [row] = services.transfers.list({ currency: 'USD' }).items;
    expect(row).toMatchObject({ sent_converted: 200, sent_rate_match: 'exact', received_amount: 100 });
    expect(row.received_converted).toBeNull();
    expect(row.received_rate_match).toBeNull();
  });

  it('a transfer with crypto on both sides is listed in a default currency, and asks for no rate', () => {
    const { services, spot, wallet } = setup();
    const status = services.rates.syncStatus();
    const moved = addTransfer(services, { type: 'crypto', ...sentCrypto(spot.id), ...receivedCrypto(wallet.id) });
    const rows = services.transfers.list({ currency: 'EUR' }).items;
    expect(rows.map((row) => row.id)).toEqual([moved.id]);
    expect(rows[0]).toMatchObject({ sent_amount: 100, sent_converted: null, received_converted: null });
    // No rate is lacking, so no sync starts.
    expect(services.rates.syncStatus()).toEqual(status);
  });

  it('a new default currency and a change of rates leave it without a converted amount', () => {
    const { services, euro, spot } = setup();
    addTransfer(services, { type: 'crypto', ...sent(euro.id), ...receivedCrypto(spot.id) });
    const gbp = services.currencies.list({ search: 'GBP' }).items[0];
    services.currencies.favorite(gbp.id);
    addRate(services, '2026-03-10', 'EUR', 'GBP', 0.5);
    const [row] = services.transfers.list({ currency: 'GBP' }).items;
    expect(row).toMatchObject({ sent_converted: 50, received_converted: null, received_rate_match: null });
  });

  it('a side changed from money to a crypto currency loses its converted amounts', () => {
    const { services, euro, spot, earn } = setup();
    addRate(services, '2026-03-10', 'EUR', 'USD', 1.1);
    const bought = addTransfer(services, { type: 'crypto', ...sent(euro.id), ...receivedCrypto(spot.id) });
    unwrap(services.transfers.update(bought.id, { from_account_id: earn.id, sent_currency: 'USDT' }));
    const [row] = services.transfers.list({ currency: 'USD' }).items;
    expect(row).toMatchObject({ sent_currency: 'USDT', sent_converted: null, sent_rate_match: null });
  });
});
