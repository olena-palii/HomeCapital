import { describe, it, expect } from 'vitest';
import type { CryptoInvestmentField } from '@services';
import { unwrap } from '../helpers';
import { newCryptoServices, addCryptoInvestment, addEurRate } from './helpers';

const COLUMNS = [
  'date',
  'exchange',
  'asset',
  'operation',
  'quantity',
  'price',
  'converted_price',
  'original_amount',
  'original_currency',
  'amount',
  'currency',
  'description',
] as CryptoInvestmentField[];

describe('CryptoInvestmentService export', () => {
  it('writes the exchange by its name and the asset by its code, and the file imports back as is', () => {
    const services = newCryptoServices();
    addEurRate(services);
    addCryptoInvestment(services, { quantity: 0.5, original_amount: 1, description: 'Top up' });

    const exported = unwrap(services.cryptoInvestments.export({ currency: 'USD' }, COLUMNS));

    expect(exported).toEqual([
      COLUMNS,
      ['2026-03-10', 'Binance', 'USDT', 'Buy', '0.5', '2', '4', '1', 'EUR', '2', 'USD', 'Top up'],
    ]);
    const other = newCryptoServices();
    expect(other.cryptoInvestments.import(exported)).toMatchObject({ imported: 1, failed: 0 });
    expect(other.cryptoInvestments.list().items).toMatchObject([
      { exchange: 'Binance', asset: 'USDT', quantity: 0.5, price: 2, original_amount: 1 },
    ]);
  });
});

describe('CryptoInvestmentService import', () => {
  it('import of crypto investments reads the amount and does not read a column of prices', () => {
    const services = newCryptoServices();

    const result = services.cryptoInvestments.import([
      ['date', 'exchange', 'asset', 'operation', 'quantity', 'price', 'original_amount', 'original_currency'],
      ['2026-03-11', 'Binance', 'USDT', 'buy', '0.003', '5', '100', 'EUR'],
      ['2026-03-12', 'Binance', 'USDT', 'buy', '1', '100', '', 'EUR'],
    ]);

    expect([result.imported, result.failed]).toEqual([1, 1]);
    expect(result.failedRows[1]).toContain('Original amount is required');
    expect(services.cryptoInvestments.list().items).toMatchObject([
      { quantity: 0.003, original_amount: 100, price: 33333.33333333 },
    ]);
  });

  it('finds the exchange by name, adds a new asset once and counts it, and skips a row already stored', () => {
    const services = newCryptoServices();
    addCryptoInvestment(services);
    const file = [
      ['date', 'exchange', 'asset', 'operation', 'quantity', 'original_amount', 'original_currency'],
      ['2026-03-10', 'binance', 'usdt', 'Buy', '1000', '920', 'EUR'],
      ['2026-03-11', 'Binance', 'sol', 'BUY', '2', '280', 'EUR'],
      ['2026-03-12', 'BINANCE', 'SOL', 'sell', '1', '150', 'EUR'],
      ['2026-03-12', 'Kraken', 'SOL', 'sell', '1', '150', 'EUR'],
    ];

    const result = services.cryptoInvestments.import(file);

    expect([result.imported, result.duplicates, result.failed]).toEqual([2, 1, 1]);
    expect(result.created).toEqual({ asset: 1 });
    expect(services.cryptoInvestments.list({ asset: ['SOL'] }).items.map((row) => row.operation)).toEqual([
      'sell',
      'buy',
    ]);
  });
});
