import { describe, it, expect } from 'vitest';
import type { InvestmentField } from '@services';
import { unwrap } from '../helpers';
import { newInvestmentServices, addInvestment, addUsdRate } from './helpers';

const FILE_WITH_IGNORED_PRICE_AND_ASSET_CLASS = [
  [
    'date',
    'broker',
    'stock',
    'operation',
    'quantity',
    'price',
    'original_amount',
    'original_currency',
    'asset_class',
    'description',
  ],
  ['2026-03-10', 'ibkr', 'vt', 'Buy', '12', '5', '1711.44', 'USD', 'Equities', 'Monthly'],
  ['2026-03-11', 'Interactive Brokers', 'BNDX', 'SELL', '0.5', '999', '25', 'EUR', '', ''],
  ['2026-03-12', 'IBKR', 'bndx', 'buy', '1', '', '50', 'EUR', '', ''],
];

const COLUMNS = [
  'date',
  'broker',
  'stock',
  'operation',
  'quantity',
  'price',
  'converted_price',
  'original_amount',
  'original_currency',
  'amount',
  'currency',
  'asset_class',
  'description',
] as InvestmentField[];

describe('InvestmentService export', () => {
  it('writes the columns of an investment, with the broker by its code and the stock by its ticker', () => {
    const services = newInvestmentServices();
    addUsdRate(services);
    const investment = addInvestment(services, { quantity: 10, original_amount: 100, description: 'Monthly' });
    unwrap(services.stocks.update(investment.stock_id, { asset_class: 'equities' }));

    expect(unwrap(services.investments.export({ currency: 'EUR' }, COLUMNS))).toEqual([
      COLUMNS,
      ['2026-03-10', 'IBKR', 'VT', 'Buy', '10', '10', '5', '100', 'USD', '50', 'EUR', 'Equities', 'Monthly'],
    ]);
  });

  it('export writes the worked out price', () => {
    const services = newInvestmentServices();
    addInvestment(services, { quantity: 7.3, original_amount: 1000 });
    const columns = ['stock', 'quantity', 'price', 'original_amount'] as InvestmentField[];

    expect(unwrap(services.investments.export({}, columns))[1]).toEqual(['VT', '7.3', '136.986301', '1000']);
    expect(unwrap(services.investments.export({ currency: 'EUR' }, columns))[1]).toEqual([
      'VT',
      '7.3',
      '136.986301',
      '1000',
    ]);
  });

  it('the export of investments includes bank_description when asked', () => {
    const services = newInvestmentServices();
    const broker = services.institutions.choices(['broker']).find((i) => i.code === 'IBKR')!;
    const account = unwrap(services.accounts.create({ institution_id: broker.id, name: 'Gold', currency: 'USD' }));
    const header = ['date', 'original_amount', 'original_currency', 'bank_description'];
    services.transactions.importStatement(
      [
        {
          name: 'Transactions',
          rows: [header, ['2026-03-10', '-1000', 'USD', 'BUY 7.3 VT']],
          columns: Object.fromEntries(header.map((column) => [column, column])),
        },
      ],
      { institution_id: broker.id, account_id: account.id, file_name: 'statement.csv' },
    );
    const [transaction] = services.transactions.list().items;
    unwrap(
      services.transactionLinks.create(transaction.id, 'investments', {
        stock: 'VT',
        quantity: 7.3,
        original_amount: 1000,
      }),
    );
    addInvestment(services, { date: '2026-03-09' });
    const columns = ['date', 'stock', 'bank_description'] as InvestmentField[];

    expect(unwrap(services.investments.export({}, columns))).toEqual([
      ['date', 'stock', 'bank_description'],
      ['2026-03-10', 'VT', 'BUY 7.3 VT'],
      ['2026-03-09', 'VT', ''],
    ]);
  });
});

describe('InvestmentService import', () => {
  it('import reads the amount and does not read a column of prices', () => {
    const services = newInvestmentServices();

    const result = services.investments.import(FILE_WITH_IGNORED_PRICE_AND_ASSET_CLASS);

    expect([result.imported, result.failed]).toEqual([3, 0]);
    expect(result.created).toEqual({ stock: 2 });
    expect(services.investments.list({ currency: 'EUR', sortBy: 'date', sortOrder: 'asc' }).items).toMatchObject([
      {
        date: '2026-03-10',
        broker: 'IBKR',
        stock: 'VT',
        operation: 'buy',
        quantity: 12,
        price: 142.62,
        original_amount: 1711.44,
        original_currency: 'USD',
        asset_class: null,
        description: 'Monthly',
        origin: 'imported',
      },
      { stock: 'BNDX', operation: 'sell', quantity: 0.5, price: 50, original_amount: 25 },
      { stock: 'BNDX', operation: 'buy', quantity: 1, price: 50, original_amount: 50 },
    ]);
    expect(services.stocks.choices().map((s) => s.ticker)).toEqual(['BNDX', 'VT']);
  });

  it('reads a broker statement whose columns are mapped to the fields, the stock from Symbol', () => {
    const services = newInvestmentServices();
    unwrap(services.stocks.create({ ticker: 'VT' }));

    const result = services.investments.import(
      [
        ['Date', 'Description', 'Transaction Type', 'Symbol', 'Quantity', 'Amount', 'Price Currency', 'Broker'],
        ['2025-12-12', 'VANGUARD TOT WORLD STK ETF', 'Buy', 'VT', '12.0', '1711.44', 'USD', 'IBKR'],
        ['2023-01-10', 'ISHARES GOLD TRUST', 'Buy', 'IAU', '8.0', '284.12', 'USD', 'IBKR'],
      ],
      {
        columns: {
          Date: 'date',
          'Transaction Type': 'operation',
          Symbol: 'stock',
          Quantity: 'quantity',
          Amount: 'original_amount',
          'Price Currency': 'original_currency',
          Broker: 'broker_id',
        },
      },
    );

    expect([result.imported, result.failed, result.created]).toEqual([2, 0, { stock: 1 }]);
    expect(services.investments.list().items.map((r) => [r.stock, r.original_amount])).toEqual([
      ['VT', 1711.44],
      ['IAU', 284.12],
    ]);
  });

  it('a row without a required column, with a bad ticker, or with a bank fails', () => {
    const services = newInvestmentServices();
    unwrap(services.institutions.create({ name: 'Monobank', kind: 'bank' }));

    const result = services.investments.import([
      ['date', 'broker', 'stock', 'operation', 'quantity', 'original_amount', 'original_currency'],
      ['2026-03-10', 'IBKR', 'VT', 'buy', '', '1', 'USD'],
      ['2026-03-10', 'IBKR', 'BRK B', 'buy', '1', '1', 'USD'],
      ['2026-03-10', 'Monobank', 'VT', 'buy', '1', '1', 'USD'],
    ]);

    expect([result.imported, result.failed]).toEqual([0, 3]);
    expect(result.failedRows[1]).toContain('Quantity is required');
    expect(result.failedRows[2]).toContain('Invalid stock: BRK B. Expected format: AAPL');
    expect(result.failedRows[3]).toContain('Broker must be a broker');
    expect(services.stocks.choices()).toEqual([]);
  });

  it('a row equal to a stored investment is a duplicate, and identical rows of one file are counted', () => {
    const services = newInvestmentServices();
    services.investments.import(FILE_WITH_IGNORED_PRICE_AND_ASSET_CLASS);

    const second = services.investments.import([
      ...FILE_WITH_IGNORED_PRICE_AND_ASSET_CLASS,
      FILE_WITH_IGNORED_PRICE_AND_ASSET_CLASS[1],
    ]);

    expect([second.imported, second.duplicates]).toEqual([1, 3]);
    expect(services.investments.list().total).toBe(4);
  });

  it('two rows that differ only in the amount are not duplicates', () => {
    const services = newInvestmentServices();
    const header = ['date', 'broker', 'stock', 'operation', 'quantity', 'original_amount', 'original_currency'];
    services.investments.import([header, ['2026-03-10', 'IBKR', 'VT', 'buy', '1', '100', 'USD']]);

    const second = services.investments.import([
      header,
      ['2026-03-10', 'IBKR', 'VT', 'buy', '1', '100.01', 'USD'],
      ['2026-03-10', 'IBKR', 'VT', 'buy', '1', '100', 'USD'],
    ]);

    expect([second.imported, second.duplicates]).toEqual([1, 1]);
  });

  it('investments that differ in the fourth decimal of the quantity are not duplicates', () => {
    const services = newInvestmentServices();
    const header = ['date', 'broker', 'stock', 'operation', 'quantity', 'original_amount', 'original_currency'];
    services.investments.import([header, ['2026-03-10', 'IBKR', 'VT', 'buy', '0.0001', '100', 'USD']]);

    const second = services.investments.import([header, ['2026-03-10', 'IBKR', 'VT', 'buy', '0.0002', '100', 'USD']]);

    expect([second.imported, second.duplicates]).toEqual([1, 0]);
  });

  it('an exported file imports back as is', () => {
    const services = newInvestmentServices();
    addUsdRate(services);
    addInvestment(services, { description: 'Monthly' });
    addInvestment(services, {
      date: '2026-03-11',
      stock: 'BNDX',
      operation: 'sell',
      quantity: 0.5,
      original_amount: 25,
    });
    const exported = unwrap(services.investments.export({ currency: 'EUR' }, COLUMNS));

    const target = newInvestmentServices();
    const result = target.investments.import(exported);

    expect([result.imported, result.failed]).toEqual([2, 0]);
    expect(target.investments.list().items.map((r) => [r.date, r.stock, r.operation, r.original_amount])).toEqual([
      ['2026-03-11', 'BNDX', 'sell', 25],
      ['2026-03-10', 'VT', 'buy', 1711.44],
    ]);
  });
});
