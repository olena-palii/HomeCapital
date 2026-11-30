import { describe, it, expect } from 'vitest';
import { unwrap } from '../helpers';
import { newServices } from './helpers';

describe('StockService', () => {
  it('creates a stock with a ticker, an asset class, and a currency, and lists it', () => {
    const { stocks } = newServices();
    unwrap(stocks.create({ ticker: 'VT', asset_class: 'equities', currency: 'USD' }));
    unwrap(stocks.create({ ticker: 'BNDX' }));

    expect(stocks.list().items.map(({ ticker, asset_class, currency }) => ({ ticker, asset_class, currency }))).toEqual(
      [
        { ticker: 'BNDX', asset_class: null, currency: null },
        { ticker: 'VT', asset_class: 'equities', currency: 'USD' },
      ],
    );
  });
});

describe('StockService ticker', () => {
  it('stores the ticker in capitals without surrounding spaces; a second vt is a "Duplicate entry"', () => {
    const { stocks } = newServices();
    expect(unwrap(stocks.create({ ticker: ' vt ' })).ticker).toBe('VT');
    expect(stocks.create({ ticker: 'vt' })).toEqual({ ok: false, issues: [{ message: 'Duplicate entry' }] });
    const bndx = unwrap(stocks.create({ ticker: 'BNDX' }));
    expect(stocks.update(bndx.id, { ticker: 'Vt' })).toEqual({ ok: false, issues: [{ message: 'Duplicate entry' }] });
  });

  it('rejects a ticker in the wrong format, an unknown asset class, and an unknown currency', () => {
    const { stocks } = newServices();
    expect(stocks.create({ ticker: '' })).toEqual({
      ok: false,
      issues: [{ field: 'ticker', message: 'Ticker is required' }],
    });
    expect(stocks.create({ ticker: 'BRK B' })).toEqual({
      ok: false,
      issues: [{ field: 'ticker', message: 'Invalid ticker: BRK B. Expected format: AAPL' }],
    });
    expect(stocks.create({ ticker: 'VT', asset_class: 'stocks' })).toEqual({
      ok: false,
      issues: [
        {
          field: 'asset_class',
          message: 'Invalid asset_class: stocks. Expected format: bonds | reit | commodities | equities',
        },
      ],
    });
    expect(stocks.create({ ticker: 'VT', currency: 'XXX' })).toEqual({
      ok: false,
      issues: [{ field: 'currency', message: 'Unsupported currency: XXX' }],
    });
    expect(stocks.list().total).toBe(0);
  });
});

describe('StockService.update', () => {
  it('takes a partial set of fields; an empty asset class or currency clears it', () => {
    const { stocks } = newServices();
    const vt = unwrap(stocks.create({ ticker: 'VT', asset_class: 'equities', currency: 'USD' }));

    expect(unwrap(stocks.update(vt.id, { asset_class: 'bonds' }))).toMatchObject({
      ticker: 'VT',
      asset_class: 'bonds',
      currency: 'USD',
    });
    expect(unwrap(stocks.update(vt.id, { asset_class: '', currency: null }))).toMatchObject({
      ticker: 'VT',
      asset_class: null,
      currency: null,
    });
  });
});

describe('StockService description', () => {
  it('is optional, up to 500 characters, and cleared by an empty value', () => {
    const { stocks } = newServices();
    expect(unwrap(stocks.create({ ticker: 'BNDX' })).description).toBeNull();
    const vt = unwrap(stocks.create({ ticker: 'VT', description: ' Vanguard Total World Stock ETF ' }));
    expect(vt.description).toBe('Vanguard Total World Stock ETF');

    expect(stocks.update(vt.id, { description: 'x'.repeat(501) }).ok).toBe(false);
    expect(unwrap(stocks.update(vt.id, { description: '' })).description).toBeNull();
  });
});

describe('StockService sync_symbol', () => {
  it('is stored in capitals without surrounding spaces, and is none by default', () => {
    const { stocks } = newServices();
    expect(unwrap(stocks.create({ ticker: 'WEBN', sync_symbol: ' webn.de ' })).sync_symbol).toBe('WEBN.DE');
    expect(unwrap(stocks.create({ ticker: 'VT' })).sync_symbol).toBeNull();
  });

  it('is rejected in the wrong format, and two stocks may share one', () => {
    const { stocks } = newServices();
    expect(stocks.create({ ticker: 'WEBN', sync_symbol: 'WEBN DE' })).toEqual({
      ok: false,
      issues: [{ field: 'sync_symbol', message: 'Invalid sync_symbol: WEBN DE. Expected format: AAPL' }],
    });
    unwrap(stocks.create({ ticker: 'WEBN', sync_symbol: 'WEBN.DE' }));
    expect(unwrap(stocks.create({ ticker: 'WEBN.DE', sync_symbol: 'WEBN.DE' })).sync_symbol).toBe('WEBN.DE');
  });

  it('is set by an update and cleared by an empty value', () => {
    const { stocks } = newServices();
    const vwra = unwrap(stocks.create({ ticker: 'VWRA' }));
    expect(unwrap(stocks.update(vwra.id, { sync_symbol: 'VWRA.L' })).sync_symbol).toBe('VWRA.L');
    expect(unwrap(stocks.update(vwra.id, { sync_symbol: '' })).sync_symbol).toBeNull();
  });
});

describe('StockService.batchUpdate', () => {
  it('changes the asset class, clears it with an empty value, and rejects any other field', () => {
    const { stocks } = newServices();
    const vt = unwrap(stocks.create({ ticker: 'VT' }));
    const bndx = unwrap(stocks.create({ ticker: 'BNDX', asset_class: 'bonds' }));
    const gld = unwrap(stocks.create({ ticker: 'GLD', asset_class: 'commodities' }));

    expect(unwrap(stocks.batchUpdate([vt.id, bndx.id], { asset_class: 'equities' }))).toEqual({ updated: 2 });
    expect(stocks.list().items.map((s) => s.asset_class)).toEqual(['equities', 'commodities', 'equities']);

    unwrap(stocks.batchUpdate([gld.id], { asset_class: '' }));
    expect(stocks.get(gld.id)?.asset_class).toBeNull();

    expect(stocks.batchUpdate([vt.id], { currency: 'USD' })).toEqual({
      ok: false,
      issues: [{ field: 'currency', message: 'Batch update is not supported for currency field' }],
    });
    expect(stocks.batchUpdate([vt.id], { description: 'ETF' })).toEqual({
      ok: false,
      issues: [{ field: 'description', message: 'Batch update is not supported for description field' }],
    });
    expect(stocks.batchUpdate([vt.id], { ticker: 'VTI' })).toEqual({
      ok: false,
      issues: [{ field: 'ticker', message: 'Batch update is not supported for ticker field' }],
    });
    expect(stocks.batchUpdate([vt.id], { sync_symbol: 'VT' })).toEqual({
      ok: false,
      issues: [{ field: 'sync_symbol', message: 'Batch update is not supported for sync_symbol field' }],
    });
  });
});

describe('StockService status', () => {
  it('is ok for a new stock and is not an input of create, update, bulk update, or import', () => {
    const { stocks } = newServices();
    const created = unwrap(stocks.create({ ticker: 'VT', status: 'unverified' } as never));
    expect(created.status).toBe('ok');

    expect(unwrap(stocks.update(created.id, { status: 'unverified' } as never)).status).toBe('ok');
    expect(stocks.batchUpdate([created.id], { status: 'unverified' } as never).ok).toBe(false);
    stocks.import([
      ['ticker', 'status'],
      ['BNDX', 'unverified'],
    ]);

    expect(stocks.list().items.map((s) => s.status)).toEqual(['ok', 'ok']);
  });

  it('is not exported', () => {
    const { stocks } = newServices();
    expect(stocks.describe().exportColumns).not.toContain('status');
    expect(stocks.export({}, ['status'])).toEqual({
      ok: false,
      issues: [{ message: 'Unknown export column: status' }],
    });
  });
});
