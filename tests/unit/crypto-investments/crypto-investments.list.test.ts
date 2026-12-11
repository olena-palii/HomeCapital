import { describe, it, expect } from 'vitest';
import { unwrap } from '../helpers';
import { linksSetup } from '../transaction-links/helpers';
import { importInto } from '../transactions/helpers';
import { newCryptoServices, addCryptoInvestment, addEurRate } from './helpers';

/** Services with four crypto investments of 2026 and one of 2025. */
function setup() {
  const services = newCryptoServices();
  addEurRate(services);
  unwrap(services.cryptoCurrencies.create({ code: 'BTC', name: 'Bitcoin' }));
  const kraken = unwrap(services.institutions.create({ name: 'Kraken', kind: 'exchange' }));
  addCryptoInvestment(services, { quantity: 100, original_amount: 100, description: 'Top up' });
  addCryptoInvestment(services, { date: '2026-03-11', asset: 'BTC', quantity: 0.001, original_amount: 90 });
  // No rate of GBP: not converted.
  addCryptoInvestment(services, { date: '2026-03-12', quantity: 10, original_amount: 10, original_currency: 'GBP' });
  addCryptoInvestment(services, {
    date: '2026-03-13',
    operation: 'sell',
    quantity: 20,
    original_amount: 20,
    exchange_id: kraken.id,
  });
  addCryptoInvestment(services, { date: '2025-03-10', operation: 'sell', quantity: 1, original_amount: 1000 });
  return { services, kraken };
}

const dates = (items: { date: string }[]) => items.map((row) => row.date);

describe('CryptoInvestmentService.list', () => {
  it('converts the proceeds into each default currency and lists them with the converted price', () => {
    const services = newCryptoServices();
    addEurRate(services);
    addCryptoInvestment(services);

    const [row] = services.cryptoInvestments.list({ currency: 'USD' }).items;

    expect(row).toMatchObject({ asset: 'USDT', exchange: 'Binance', amount: 1840, currency: 'USD' });
    expect(row.converted_price).toBeCloseTo(1.84);
  });

  it('filters by asset, exchange, and operation, and searches the code and the name of the asset', () => {
    const { services, kraken } = setup();
    const list = (filter: object) => dates(services.cryptoInvestments.list(filter).items);

    expect(list({ asset: ['btc'] })).toEqual(['2026-03-11']);
    expect(list({ asset: ['NONE'] })).toEqual([]);
    expect(list({ exchange_id: [kraken.id] })).toEqual(['2026-03-13']);
    expect(list({ operation: ['sell'] })).toEqual(['2026-03-13', '2025-03-10']);
    expect(list({ search: 'bitc' })).toEqual(['2026-03-11']);
    expect(list({ search: 'btc' })).toEqual(['2026-03-11']);
    expect(list({ search: 'top' })).toEqual(['2026-03-10']);
  });

  it('the summary totals the matching buys and the matching sales apart, each with its unconverted count', () => {
    const { services } = setup();

    const { summary } = services.cryptoInvestments.list({
      currency: 'USD',
      date_from: '2026-01-01',
      date_to: '2026-12-31',
    });

    expect(summary).toEqual({
      buy: { totalAmount: 380, currency: 'USD', unconverted: 1, count: 3 },
      sell: { totalAmount: 40, currency: 'USD', unconverted: 0, count: 1 },
    });
  });

  it('the asset options are the codes of the crypto currencies of the crypto investments', () => {
    const { services } = setup();
    unwrap(services.cryptoCurrencies.create({ code: 'ETH' }));

    expect(services.cryptoInvestments.options('asset')).toEqual(['BTC', 'USDT']);
  });

  it('crypto investments join the year list', () => {
    const { services } = setup();

    expect(services.years.list().map((year) => year.year)).toEqual(expect.arrayContaining([2025, 2026]));
  });
});

describe('CryptoInvestmentService.list in the order of the transactions', () => {
  it('crypto investments of one date are listed by the sequence of their transactions by default', () => {
    const { services } = linksSetup();
    const kraken = unwrap(services.institutions.create({ name: 'Kraken', kind: 'exchange' }));
    const spot = unwrap(services.accounts.create({ institution_id: kraken.id, name: 'Spot', currency: 'EUR' }));
    unwrap(services.cryptoCurrencies.create({ code: 'BTC', name: 'Bitcoin' }));
    importInto(services, kraken.id, spot.id, [
      ['date', 'original_amount', 'original_currency', 'bank_description', 'bank_asset', 'bank_quantity'],
      ['2026-03-10', '-100', 'EUR', 'Buy BTC', 'BTC', '0.001'],
      ['2026-03-10', '-200', 'EUR', 'Buy BTC again', 'BTC', '0.002'],
    ]);
    const tx = (description: string) =>
      services.transactions.list({ size: 100 }).items.find((item) => item.bank_description === description)!.id;
    const second = unwrap(
      services.transactionLinks.create(tx('Buy BTC again'), 'crypto_investments', {
        asset: 'BTC',
        quantity: 0.002,
        original_amount: 200,
      }),
    );
    const first = unwrap(
      services.transactionLinks.create(tx('Buy BTC'), 'crypto_investments', {
        asset: 'BTC',
        quantity: 0.001,
        original_amount: 100,
      }),
    );
    const ids = (options = {}) => services.cryptoInvestments.list(options).items.map((item) => item.id);

    expect(ids({ currency: 'EUR' })).toEqual([first.id, second.id]);
  });
});
