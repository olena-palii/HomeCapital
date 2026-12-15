import { describe, expect, it } from 'vitest';
import { importInto } from '../transactions/helpers';
import { linksSetup, unwrap } from './helpers';

/** The columns of a statement of a broker or an exchange: with the asset and the quantity of a trade. */
const TRADES_HEADER = [
  'date',
  'original_amount',
  'original_currency',
  'bank_description',
  'bank_asset',
  'bank_quantity',
];

/**
 * The links setup with trades on the USD account Gold of IBKR, all on 2026-03-10: `-1000 Buy ACME` of 7.3 ACME,
 * `+301.50 Sell ACME` of -2 ACME, and `-1002 Buy with fee` of 7.3 ACME.
 */
function tradesSetup() {
  const base = linksSetup();
  const { services, ibkr, gold } = base;
  importInto(services, ibkr.id, gold.id, [
    TRADES_HEADER,
    ['2026-03-10', '-1000', 'USD', 'Buy ACME', 'ACME', '7.3'],
    ['2026-03-10', '301.5', 'USD', 'Sell ACME', 'ACME', '-2'],
    ['2026-03-10', '-1002', 'USD', 'Buy with fee', 'ACME', '7.3'],
  ]);
  return base;
}

/**
 * The trades setup with the exchange Kraken, its EUR account Spot, the coin BTC, and on Spot `-100 Buy BTC` of 0.001
 * BTC on 2026-03-10.
 */
function cryptoSetup() {
  const base = tradesSetup();
  const { services } = base;
  const kraken = unwrap(services.institutions.create({ name: 'Kraken', kind: 'exchange' }));
  const spot = unwrap(services.accounts.create({ institution_id: kraken.id, name: 'Spot', currency: 'EUR' }));
  unwrap(services.cryptoCurrencies.create({ code: 'BTC', name: 'Bitcoin' }));
  importInto(services, kraken.id, spot.id, [TRADES_HEADER, ['2026-03-10', '-100', 'EUR', 'Buy BTC', 'btc', '0.001']]);
  return { ...base, kraken, spot };
}

describe('TransactionLinkService and investments', () => {
  it('an investment made of a transaction of a broker account takes its date, currency, and broker, is a buy, and the transaction is approved', () => {
    const { services, ibkr, tx, statusOf, link } = tradesSetup();

    const { id } = link('Buy ACME', 'investments', { stock: 'ACME', quantity: 7.3, original_amount: 1000 });

    expect(services.investments.get(id)).toMatchObject({
      date: '2026-03-10',
      original_currency: 'USD',
      broker_id: ibkr.id,
      operation: 'buy',
      stock: 'ACME',
      quantity: 7.3,
      original_amount: 1000,
      transaction_id: tx('Buy ACME'),
    });
    expect(statusOf(tx('Buy ACME'))).toBe('approved');
  });

  it('defaults give the amount that is left without its sign, buy for money out and sell for money in', () => {
    const { services, ibkr, tx } = tradesSetup();
    const defaults = (description: string) =>
      unwrap(services.transactionLinks.defaults(tx(description), 'investments'));

    expect(defaults('Buy ACME')).toMatchObject({
      date: '2026-03-10',
      original_currency: 'USD',
      broker_id: ibkr.id,
      operation: 'buy',
      original_amount: 1000,
    });
    expect(defaults('Sell ACME')).toMatchObject({ broker_id: ibkr.id, operation: 'sell', original_amount: 301.5 });
  });

  it('defaults give the quantity of the transaction, and the stock whose ticker is its asset', () => {
    const { services, tx } = tradesSetup();
    unwrap(services.stocks.create({ ticker: 'ACME' }));
    const defaults = (description: string) =>
      unwrap(services.transactionLinks.defaults(tx(description), 'investments'));

    expect(defaults('Buy ACME')).toMatchObject({ quantity: 7.3, stock: 'ACME' });
    expect(defaults('Sell ACME')).toMatchObject({ quantity: 2, stock: 'ACME' });
  });

  it('a transaction without a quantity or an asset leaves them out; an asset no stock or coin has is given as written', () => {
    const { services, tx } = tradesSetup();
    const defaults = (description: string, table: 'investments' | 'crypto_investments' = 'investments') =>
      unwrap(services.transactionLinks.defaults(tx(description), table));

    expect(defaults('Dividend')).not.toHaveProperty('quantity');
    expect(defaults('Dividend')).not.toHaveProperty('stock');
    expect(defaults('Buy ACME')).toMatchObject({ stock: 'ACME' });
    expect(defaults('Buy ACME', 'crypto_investments')).toMatchObject({ asset: 'ACME' });
    expect(services.stocks.findByTicker('ACME')).toBeNull();
    expect(services.cryptoCurrencies.findByCode('ACME')).toBeNull();
  });

  it('the date, currency, broker, and operation sent are replaced; the amount, the quantity, and the stock are kept', () => {
    const { services, ibkr, tx, link } = tradesSetup();
    const other = unwrap(services.institutions.create({ name: 'Freedom', kind: 'broker', code: 'FF' }));

    const { id } = link('Buy ACME', 'investments', {
      date: '2026-01-01',
      original_currency: 'EUR',
      broker_id: other.id,
      operation: 'sell',
      stock: 'VT',
      quantity: 3,
      original_amount: 999,
    });

    expect(services.investments.get(id)).toMatchObject({
      date: '2026-03-10',
      original_currency: 'USD',
      broker_id: ibkr.id,
      operation: 'buy',
      stock: 'VT',
      quantity: 3,
      original_amount: 999,
      transaction_id: tx('Buy ACME'),
    });
  });

  it('an investment and a commission add up to a trade with its fee', () => {
    const { services, tx, statusOf, link } = tradesSetup();

    link('Buy with fee', 'investments', { stock: 'ACME', quantity: 7.3, original_amount: 1000 });
    expect(statusOf(tx('Buy with fee'))).toBe('pending');
    expect(unwrap(services.transactionLinks.defaults(tx('Buy with fee'), 'commissions')).original_amount).toBe(2);
    link('Buy with fee', 'commissions', { original_amount: 2, type: 'broker' });

    expect(statusOf(tx('Buy with fee'))).toBe('approved');
    expect(unwrap(services.transactionLinks.records(tx('Buy with fee')))).toMatchObject({
      linked: -1002,
      remainder: 0,
    });
  });

  it('a sale adds its amount, a buy adds minus its amount', () => {
    const { services, tx, statusOf, link } = tradesSetup();

    link('Sell ACME', 'investments', { stock: 'ACME', quantity: 2, original_amount: 301.5 });
    link('Buy ACME', 'investments', { stock: 'ACME', quantity: 7.3, original_amount: 1000 });

    const adds = (description: string) =>
      unwrap(services.transactionLinks.records(tx(description))).records.map((record) => record.adds);
    expect(adds('Sell ACME')).toEqual([301.5]);
    expect(adds('Buy ACME')).toEqual([-1000]);
    expect(statusOf(tx('Sell ACME'))).toBe('approved');
  });

  it('an investment of a transaction on an account of a bank is refused with the issue of the broker', () => {
    const { services, tx, statusOf } = tradesSetup();

    expect(
      services.transactionLinks.create(tx('Groceries'), 'investments', {
        stock: 'VT',
        quantity: 1,
        original_amount: 45,
      }),
    ).toMatchObject({ ok: false, issues: [{ field: 'broker_id', message: 'Broker must be a broker' }] });
    expect(statusOf(tx('Groceries'))).toBe('pending');
    expect(services.investments.list().total).toBe(0);
  });

  it('a crypto investment takes the exchange of the account and the coin whose code is the asset', () => {
    const { services, kraken, tx, statusOf, link } = cryptoSetup();

    const defaults = unwrap(services.transactionLinks.defaults(tx('Buy BTC'), 'crypto_investments'));
    expect(defaults).toEqual({
      date: '2026-03-10',
      original_currency: 'EUR',
      exchange_id: kraken.id,
      operation: 'buy',
      original_amount: 100,
      quantity: 0.001,
      asset: 'BTC',
    });

    const { id } = link('Buy BTC', 'crypto_investments', { asset: 'BTC', quantity: 0.001, original_amount: 100 });
    expect(services.cryptoInvestments.get(id)).toMatchObject({
      exchange_id: kraken.id,
      asset: 'BTC',
      operation: 'buy',
      price: 100000,
      transaction_id: tx('Buy BTC'),
    });
    expect(statusOf(tx('Buy BTC'))).toBe('approved');
  });

  it('records list a trade with the ticker or the code as its label, and of gives the transaction of a trade', () => {
    const { services, tx, link } = cryptoSetup();
    const stock = link('Buy ACME', 'investments', { stock: 'ACME', quantity: 7.3, original_amount: 1000 });
    const coin = link('Buy BTC', 'crypto_investments', { asset: 'BTC', quantity: 0.001, original_amount: 100 });

    expect(unwrap(services.transactionLinks.records(tx('Buy ACME'))).records).toMatchObject([
      { table: 'investments', id: stock.id, original_amount: 1000, adds: -1000, description: null, label: 'ACME' },
    ]);
    expect(unwrap(services.transactionLinks.records(tx('Buy BTC'))).records).toMatchObject([
      { table: 'crypto_investments', id: coin.id, label: 'BTC' },
    ]);
    expect(services.transactionLinks.of('investments', stock.id)).toMatchObject({
      id: tx('Buy ACME'),
      status: 'approved',
      bank_description: 'Buy ACME',
    });
    expect(services.transactionLinks.of('crypto_investments', coin.id)).toMatchObject({ id: tx('Buy BTC') });
  });

  it('an update of the date, currency, broker, or operation of a linked investment fails on that field', () => {
    const { services, tx, link } = tradesSetup();
    const other = unwrap(services.institutions.create({ name: 'Freedom', kind: 'broker', code: 'FF' }));
    const { id } = link('Buy ACME', 'investments', { stock: 'ACME', quantity: 7.3, original_amount: 1000 });

    for (const patch of [
      { date: '2026-03-11' },
      { original_currency: 'EUR' },
      { broker_id: other.id },
      { operation: 'sell' },
    ])
      expect(services.investments.update(id, patch)).toEqual({
        ok: false,
        issues: [{ field: Object.keys(patch)[0], message: 'Follows the linked transaction' }],
      });
    expect(services.investments.update(id, { transaction_id: tx('Sell ACME') })).toMatchObject({
      ok: false,
      issues: [{ field: 'transaction_id', message: 'The transaction of a record is not changed' }],
    });
    expect(services.investments.get(id)).toMatchObject({
      date: '2026-03-10',
      operation: 'buy',
      transaction_id: tx('Buy ACME'),
    });
  });

  it('the amount, the quantity, the stock, and the description of a linked investment are updated', () => {
    const { services, link } = tradesSetup();
    const { id } = link('Buy ACME', 'investments', { stock: 'ACME', quantity: 7.3, original_amount: 1000 });

    const updated = unwrap(
      services.investments.update(id, {
        date: '2026-03-10',
        operation: 'buy',
        original_amount: 990,
        quantity: 9,
        stock: 'VT',
        description: 'Corrected',
      }),
    );

    expect(updated).toMatchObject({
      original_amount: 990,
      quantity: 9,
      stock: 'VT',
      description: 'Corrected',
      price: 110,
    });
  });

  it('a changed amount makes the transaction pending, and approved when the records add up again', () => {
    const { services, tx, statusOf, link } = tradesSetup();
    const { id } = link('Buy with fee', 'investments', { stock: 'ACME', quantity: 7.3, original_amount: 1002 });
    expect(statusOf(tx('Buy with fee'))).toBe('approved');

    unwrap(services.investments.update(id, { original_amount: 1000 }));
    expect(statusOf(tx('Buy with fee'))).toBe('pending');
    link('Buy with fee', 'commissions', { original_amount: 2, type: 'broker' });

    expect(statusOf(tx('Buy with fee'))).toBe('approved');
  });

  it('a batch update skips the locked fields of linked investments and answers how many', () => {
    const { services, ibkr, link } = tradesSetup();
    const linked = link('Buy ACME', 'investments', { stock: 'ACME', quantity: 7.3, original_amount: 1000 });
    const free = unwrap(
      services.investments.create({
        date: '2026-03-10',
        broker_id: ibkr.id,
        stock: 'VT',
        operation: 'buy',
        quantity: 1,
        original_amount: 100,
        original_currency: 'USD',
      }),
    );

    const result = services.investments.batchUpdate([linked.id, free.id], {
      date: '2026-03-01',
      operation: 'sell',
      description: 'Moved',
    });

    expect(result).toEqual({ ok: true, data: { updated: 2, locked: 1 } });
    expect(services.investments.get(linked.id)).toMatchObject({
      date: '2026-03-10',
      operation: 'buy',
      description: 'Moved',
    });
    expect(services.investments.get(free.id)).toMatchObject({
      date: '2026-03-01',
      operation: 'sell',
      description: 'Moved',
    });
  });

  it('a linked crypto investment keeps its exchange and its operation', () => {
    const { services, kraken, link } = cryptoSetup();
    const other = unwrap(services.institutions.create({ name: 'Bybit', kind: 'exchange' }));
    const { id } = link('Buy BTC', 'crypto_investments', { asset: 'BTC', quantity: 0.001, original_amount: 100 });

    for (const patch of [{ exchange_id: other.id }, { operation: 'sell' }])
      expect(services.cryptoInvestments.update(id, patch)).toEqual({
        ok: false,
        issues: [{ field: Object.keys(patch)[0], message: 'Follows the linked transaction' }],
      });
    expect(
      services.cryptoInvestments.batchUpdate([id], { exchange_id: other.id, operation: 'sell', description: 'Moved' }),
    ).toEqual({ ok: true, data: { updated: 1, locked: 1 } });
    expect(unwrap(services.cryptoInvestments.update(id, { original_amount: 90 }))).toMatchObject({ price: 90000 });
    expect(services.cryptoInvestments.get(id)).toMatchObject({
      exchange_id: kraken.id,
      operation: 'buy',
      description: 'Moved',
    });
  });
});
