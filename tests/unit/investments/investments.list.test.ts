import { describe, it, expect } from 'vitest';
import { unwrap } from '../helpers';
import { newInvestmentServices, addInvestment, addUsdRate, ibkrId } from './helpers';

/** Services with four investments of 2026 and one of 2025. */
function setup() {
  const services = newInvestmentServices();
  addUsdRate(services);
  const other = unwrap(services.institutions.create({ name: 'Freedom Finance', code: 'FF', kind: 'broker' }));
  addInvestment(services, { quantity: 10, price: 10, description: 'First' });
  addInvestment(services, { date: '2026-03-11', stock: 'BNDX', quantity: 1, price: 50, original_currency: 'EUR' });
  // No rate of GBP: not converted.
  addInvestment(services, { date: '2026-03-12', quantity: 1, price: 30, original_currency: 'GBP' });
  addInvestment(services, { date: '2026-03-13', operation: 'sell', quantity: 2, price: 20, broker_id: other.id });
  addInvestment(services, { date: '2025-03-10', operation: 'sell', quantity: 1, price: 1000 });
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
