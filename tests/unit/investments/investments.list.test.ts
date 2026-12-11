import { describe, it, expect } from 'vitest';
import { unwrap } from '../helpers';
import { linksSetup } from '../transaction-links/helpers';
import { importInto } from '../transactions/helpers';
import { newInvestmentServices, addInvestment, addUsdRate, ibkrId } from './helpers';

/** Services with four investments of 2026 and one of 2025. */
function setup() {
  const services = newInvestmentServices();
  addUsdRate(services);
  const other = unwrap(services.institutions.create({ name: 'Freedom Finance', code: 'FF', kind: 'broker' }));
  addInvestment(services, { quantity: 10, original_amount: 100, description: 'First' });
  addInvestment(services, {
    date: '2026-03-11',
    stock: 'BNDX',
    quantity: 1,
    original_amount: 50,
    original_currency: 'EUR',
  });
  // No rate of GBP: not converted.
  addInvestment(services, { date: '2026-03-12', quantity: 1, original_amount: 30, original_currency: 'GBP' });
  addInvestment(services, {
    date: '2026-03-13',
    operation: 'sell',
    quantity: 2,
    original_amount: 40,
    broker_id: other.id,
  });
  addInvestment(services, { date: '2025-03-10', operation: 'sell', quantity: 1, original_amount: 1000 });
  return { services, other };
}

const dates = (items: { date: string }[]) => items.map((row) => row.date);

describe('InvestmentService.list', () => {
  it('a row carries the converted price: the converted proceeds divided by the quantity, or null', () => {
    const services = newInvestmentServices();
    addUsdRate(services);
    addInvestment(services);
    addInvestment(services, { original_currency: 'GBP' });

    const [gbp, usd] = services.investments.list({ currency: 'EUR' }).items;

    expect(usd.converted_price).toBeCloseTo(71.31);
    expect(gbp).toMatchObject({ amount: null, converted_price: null });
  });

  it('list answers price and converted_price, and sorts by each', () => {
    const { services } = setup();
    const listed = (sortBy: 'price' | 'converted_price', sortOrder: 'asc' | 'desc') =>
      services.investments
        .list({ currency: 'EUR', sortBy, sortOrder, date_from: '2026-01-01' })
        .items.map((row) => [row.price, row.converted_price]);

    expect(listed('price', 'asc')).toEqual([
      [10, 5],
      [20, 10],
      [30, null],
      [50, 50],
    ]);
    expect(listed('converted_price', 'desc').map(([price]) => price)).toEqual([50, 20, 10, 30]);
  });

  it('without a default currency the price is still answered', () => {
    const { services } = setup();

    const prices = (currency?: string) =>
      services.investments.list({ currency, date_from: '2026-01-01' }).items.map((row) => row.price);

    expect(prices()).toEqual([20, 30, 50, 10]);
    expect(prices('GBP')).toEqual([20, 30, 50, 10]);
  });

  it('the filter Linked to a transaction keeps the investments with one, or without one', () => {
    const { services } = setup();
    const broker = services.institutions.choices(['broker']).find((i) => i.code === 'IBKR')!;
    const account = unwrap(services.accounts.create({ institution_id: broker.id, name: 'Gold', currency: 'USD' }));
    services.transactions.importStatement(
      [
        {
          name: 'Transactions',
          rows: [
            ['date', 'original_amount', 'original_currency', 'bank_description'],
            ['2026-03-14', '-500', 'USD', 'Buy VT'],
          ],
          columns: {
            date: 'date',
            original_amount: 'original_amount',
            original_currency: 'original_currency',
            bank_description: 'bank_description',
          },
        },
      ],
      { institution_id: broker.id, account_id: account.id, file_name: 'statement.csv' },
    );
    const [transaction] = services.transactions.list().items;
    const { id } = unwrap(
      services.transactionLinks.create(transaction.id, 'investments', {
        stock: 'VT',
        quantity: 5,
        original_amount: 500,
      }),
    );

    expect(services.investments.list({ transaction: true }).items.map((row) => row.id)).toEqual([id]);
    expect(services.investments.list({ transaction: false }).total).toBe(5);
    expect(services.investments.list({ transaction_id: [transaction.id] }).items.map((row) => row.id)).toEqual([id]);
  });

  it('lists newest first and filters by date range, operation, stock, broker, and original currency', () => {
    const { services, other } = setup();
    const list = (filter: object) => dates(services.investments.list(filter).items);

    expect(list({})).toEqual(['2026-03-13', '2026-03-12', '2026-03-11', '2026-03-10', '2025-03-10']);
    expect(list({ date_from: '2026-03-11', date_to: '2026-03-12' })).toEqual(['2026-03-12', '2026-03-11']);
    expect(list({ operation: ['sell'] })).toEqual(['2026-03-13', '2025-03-10']);
    expect(list({ stock: ['bndx'] })).toEqual(['2026-03-11']);
    expect(list({ stock: ['NONE'] })).toEqual([]);
    expect(list({ broker_id: [other.id] })).toEqual(['2026-03-13']);
    expect(list({ original_currency: ['EUR', 'GBP'] })).toEqual(['2026-03-12', '2026-03-11']);
    expect(list({ currency: 'EUR', stock: ['BNDX'], broker_id: [ibkrId(services)] })).toEqual(['2026-03-11']);
  });

  it('searches the date, the proceeds, the ticker, and the description', () => {
    const { services } = setup();
    const search = (term: string) => dates(services.investments.list({ search: term }).items);

    expect(search('2025')).toEqual(['2025-03-10']);
    expect(search('1000')).toEqual(['2025-03-10']);
    expect(search('bnd')).toEqual(['2026-03-11']);
    expect(search('first')).toEqual(['2026-03-10']);
  });

  it('sorts by the ticker of the stock', () => {
    const { services } = setup();
    const rows = services.investments.list({ sortBy: 'stock', sortOrder: 'asc' }).items;
    expect(rows.map((row) => row.stock)).toEqual(['BNDX', 'VT', 'VT', 'VT', 'VT']);
  });

  it('the summary totals the matching buys and the matching sales apart, each with its unconverted count', () => {
    const { services } = setup();

    const { summary } = services.investments.list({ currency: 'EUR', date_from: '2026-01-01', date_to: '2026-12-31' });

    expect(summary).toEqual({
      buy: { totalAmount: 100, currency: 'EUR', unconverted: 1, count: 3 },
      sell: { totalAmount: 20, currency: 'EUR', unconverted: 0, count: 1 },
    });
  });

  it('in a currency that is not default, every matching buy and sale is unconverted', () => {
    const { services } = setup();
    expect(services.investments.list({ currency: 'JPY' }).summary).toEqual({
      buy: { totalAmount: 0, currency: 'JPY', unconverted: 3, count: 3 },
      sell: { totalAmount: 0, currency: 'JPY', unconverted: 2, count: 2 },
    });
  });

  it('options gives the tickers and the brokers of the investments; originalCurrencies gives their currencies', () => {
    const { services, other } = setup();
    unwrap(services.stocks.create({ ticker: 'AAPL' }));

    expect(services.investments.options('stock')).toEqual(['BNDX', 'VT']);
    expect(services.investments.options('broker_id').sort()).toEqual([String(ibkrId(services)), String(other.id)]);
    expect(services.investments.options('description')).toEqual([]);
    expect(services.investments.originalCurrencies()).toEqual(['EUR', 'USD', 'GBP']);
  });
});

describe('InvestmentService.list in the order of the transactions', () => {
  it('investments of one date are listed by the sequence of their transactions by default', () => {
    const { services, ibkr, gold } = linksSetup();
    importInto(services, ibkr.id, gold.id, [
      ['date', 'original_amount', 'original_currency', 'bank_description', 'bank_asset', 'bank_quantity'],
      ['2026-03-10', '-1000', 'USD', 'Buy ACME', 'ACME', '7.3'],
      ['2026-03-10', '301.5', 'USD', 'Sell ACME', 'ACME', '-2'],
    ]);
    const tx = (description: string) =>
      services.transactions.list({ size: 100 }).items.find((item) => item.bank_description === description)!.id;
    const sell = unwrap(
      services.transactionLinks.create(tx('Sell ACME'), 'investments', {
        stock: 'ACME',
        quantity: 2,
        original_amount: 301.5,
      }),
    );
    const buy = unwrap(
      services.transactionLinks.create(tx('Buy ACME'), 'investments', {
        stock: 'ACME',
        quantity: 7.3,
        original_amount: 1000,
      }),
    );
    const ids = (options = {}) => services.investments.list(options).items.map((item) => item.id);

    expect(ids({ currency: 'USD' })).toEqual([buy.id, sell.id]);
  });
});
