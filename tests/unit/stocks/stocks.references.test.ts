import { describe, it, expect } from 'vitest';
import { unwrap } from '../helpers';
import { newServices } from './helpers';

const IN_USE = 'Stocks with related records cannot be deleted.\nPlease delete or reassign the records first.';

/** Services with the stock VT, which has two dividends, and the stock BNDX, which has none. */
function setup() {
  const services = newServices();
  const ibkr = unwrap(services.institutions.create({ name: 'Interactive Brokers', code: 'IBKR', kind: 'broker' }));
  const bndx = unwrap(services.stocks.create({ ticker: 'BNDX' }));
  for (const date of ['2026-03-10', '2026-02-10'])
    unwrap(
      services.dividends.create({
        date,
        broker_id: ibkr.id,
        stock: 'VT',
        original_amount: 10,
        original_currency: 'EUR',
      }),
    );
  return { services, vt: services.stocks.findByTicker('VT')!, bndx };
}

describe('StockService delete with related records', () => {
  it('a stock with dividends is kept, alone and in a batch, and reported by ticker; a stock without dividends is deleted', () => {
    const { services, vt, bndx } = setup();
    expect(services.stocks.delete(vt.id)).toEqual({ ok: false, issues: [{ message: IN_USE }] });

    const res = unwrap(services.stocks.batchDelete([vt.id, bndx.id]));

    expect(res.deleted).toBe(1);
    expect(res.errors.map((e) => [e.row.ticker, e.message])).toEqual([['VT', IN_USE]]);
    expect(services.stocks.choices().map((s) => s.ticker)).toEqual(['VT']);
  });
});

describe('StockService.relations', () => {
  it('the relations of a stock are its dividends, only when it has any', () => {
    const { services, vt, bndx } = setup();
    expect(services.stocks.relations(vt.id)).toEqual([{ table: 'dividends', count: 2, currencies: ['EUR'] }]);
    expect(services.stocks.relations(bndx.id)).toEqual([]);
  });
});

describe('StockService with investments', () => {
  /** Services with the stock BNDX, which has one investment and no dividend. */
  function withInvestment() {
    const { services, vt, bndx } = setup();
    const broker_id = services.institutions.choices(['broker'])[0].id;
    unwrap(
      services.investments.create({
        date: '2026-03-10',
        broker_id,
        stock: 'BNDX',
        operation: 'buy',
        quantity: 2,
        original_amount: 100,
        original_currency: 'USD',
      }),
    );
    return { services, vt, bndx };
  }

  it('a stock with investments is kept, alone and in a batch', () => {
    const { services, bndx } = withInvestment();
    expect(services.stocks.delete(bndx.id)).toEqual({ ok: false, issues: [{ message: IN_USE }] });
    expect(unwrap(services.stocks.batchDelete([bndx.id])).deleted).toBe(0);
  });

  it('the relations of a stock list its investments after its dividends', () => {
    const { services, vt, bndx } = withInvestment();
    expect(services.stocks.relations(bndx.id)).toEqual([{ table: 'investments', count: 1, currencies: ['USD'] }]);
    unwrap(
      services.investments.create({
        date: '2026-03-10',
        broker_id: services.institutions.choices(['broker'])[0].id,
        stock: 'VT',
        operation: 'buy',
        quantity: 1,
        original_amount: 1,
        original_currency: 'USD',
      }),
    );
    expect(services.stocks.relations(vt.id).map((r) => r.table)).toEqual(['dividends', 'investments']);
  });
});

describe('StockService delete with prices', () => {
  it('deleting a stock deletes its prices, and prices are not its related records', () => {
    const { services, bndx } = setup();
    unwrap(services.stockPrices.create({ date: '2026-03-10', stock: 'BNDX', close: 49.16 }));
    unwrap(services.stockPrices.create({ date: '2026-03-10', stock: 'VT', close: 116.3 }));

    expect(services.stocks.relations(bndx.id)).toEqual([]);
    expect(unwrap(services.stocks.delete(bndx.id))).toEqual({ deleted: 1 });

    expect(services.stockPrices.list().items.map((p) => p.stock)).toEqual(['VT']);
  });
});
