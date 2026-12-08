import { mkdtempSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import Papa from 'papaparse';
import { createServices } from '@services';
import type { Services } from '@services';
import { memoryDb } from '@db';
import { FakeRatesClient, NOW } from '../rates/helpers';

/** A new empty folder for one test. */
export function newFolder(): string {
  return mkdtempSync(path.join(tmpdir(), 'grand-capital-transfer-'));
}

/**
 * Every service on a new in-memory DB, with today at `NOW`, no rates online, and a folder dialog that answers `folder`.
 * @param folder - what the folder dialog answers; `null` is a canceled dialog.
 * @param choose - the folder dialog, when its answer changes during the test.
 * @param takeSnapshot - what Remove All Data calls to keep the database as a snapshot; does nothing by default.
 */
export function newDataTransferServices(
  folder: string | null,
  choose: () => string | null = () => folder,
  takeSnapshot: () => void = () => {},
): Services {
  return createServices(
    memoryDb(),
    new FakeRatesClient(() => undefined),
    () => NOW,
    undefined,
    () => Promise.resolve(choose()),
    undefined,
    takeSnapshot,
  );
}

/** Writes rows as a CSV file of the folder, as an export writes it. */
export function writeCsv(folder: string, file: string, rows: string[][]): void {
  writeFileSync(path.join(folder, file), `\uFEFF${Papa.unparse(rows)}`, 'utf8');
}

/** A new folder that holds `DATA`, as an export of a filled database writes it. */
export function dataFolder(): string {
  const folder = newFolder();
  for (const file of FILES) writeCsv(folder, file, DATA[file]);
  return folder;
}

/** Rows of a CSV file of the folder, header first, without the byte order mark. */
export function readCsv(folder: string, file: string): string[][] {
  const text = readFileSync(path.join(folder, file), 'utf8').replace(/^\uFEFF/, '');
  return Papa.parse<string[]>(text).data;
}

/** File names of the folder, A→Z. */
export function filesOf(folder: string): string[] {
  return readdirSync(folder).sort();
}

/** Every file of an exported folder, in import order. */
export const FILES = [
  'rates.csv',
  'categories.csv',
  'income-categories.csv',
  'crypto-currencies.csv',
  'institutions.csv',
  'accounts.csv',
  'cards.csv',
  'statements.csv',
  'transactions.csv',
  'stocks.csv',
  'stock_prices.csv',
  'expenses.csv',
  'incomes.csv',
  'dividends.csv',
  'investments.csv',
  'crypto-investments.csv',
  'taxes.csv',
  'commissions.csv',
  'balances.csv',
  'transfers.csv',
];

/**
 * Rows of a table as Export All writes them: the header in title case, `Original Amount` for `original_amount`.
 * @param rows - the rows, header first, with the field names as the header.
 * @returns the same rows with the header in title case.
 */
export function exported([header, ...rows]: string[][]): string[][] {
  const titled = header.map((column) =>
    column
      .split('_')
      .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
      .join(' '),
  );
  return [titled, ...rows];
}

/** Rows of every table, in the import format, with records that point at categories, institutions, accounts, and stocks. */
export const DATA: Record<string, string[][]> = {
  'rates.csv': [
    ['date', 'from_currency', 'to_currency', 'rate'],
    ['2026-03-10', 'EUR', 'UAH', '45.5'],
    ['2026-03-10', 'USD', 'UAH', '41.2'],
  ],
  'categories.csv': [
    ['name', 'mandatory', 'regular', 'color', 'icon'],
    ['Food', 'Yes', 'No', '#6fd2cf', 'pizza'],
    ['Taxes', 'Yes', 'Yes', '#a6a6a4', 'tag'],
  ],
  'income-categories.csv': [
    ['name', 'color', 'icon', 'passive', 'year', 'tax_rate'],
    ['Salary', '#84d35e', 'briefcase', 'No', '2024', '5'],
    ['Salary', '#84d35e', 'briefcase', 'No', '2025', '6'],
    ['Gift', '#f97316', 'gift', 'Yes', '', ''],
  ],
  'crypto-currencies.csv': [
    ['code', 'name'],
    ['USDT', 'Tether'],
  ],
  'institutions.csv': [
    ['code', 'name', 'kind'],
    ['IBKR', 'Interactive Brokers', 'Broker'],
    ['', 'Monobank', 'Bank'],
    ['', 'Binance', 'Exchange'],
  ],
  'accounts.csv': [
    [
      'institution',
      'name',
      'currency',
      'account_number',
      'iban',
      'status',
      'start_date',
      'start_amount',
      'start_currency',
    ],
    ['Monobank', 'Black', 'UAH', '26201234', 'UA21 3223 1300 0000 0000 9012', 'Active', '2024-01-01', '1500.5', 'UAH'],
    ['Binance', 'Euro', 'EUR', '', '', 'Active', '', '', ''],
    ['IBKR', 'Main', 'USD', '', '', 'Active', '', '', ''],
  ],
  'cards.csv': [
    ['institution', 'account', 'account_number', 'name', 'currency', 'last_four', 'status'],
    ['Monobank', 'Black', '26201234', 'Black', 'UAH', '0727', 'Active'],
  ],
  'statements.csv': [
    [
      'imported_at',
      'file_name',
      'institution',
      'accounts',
      'period_from',
      'period_to',
      'created',
      'updated',
      'changed',
    ],
  ],
  'transactions.csv': [
    [
      ...['date', 'time', 'bank_date', 'bank_time', 'institution', 'account', 'account_number'],
      ...['original_amount'],
      ...['original_currency', 'bank_description', 'bank_transaction_id', 'bank_variable_symbol'],
      ...['bank_constant_symbol', 'bank_specific_symbol', 'bank_reference', 'bank_status'],
      ...['bank_direction', 'bank_transaction_type', 'bank_counterparty', 'bank_counterparty_account'],
      ...['bank_original_amount', 'bank_original_currency', 'bank_exchange_rate', 'bank_balance_after'],
      ...['bank_category', 'bank_commission_amount', 'bank_commission_currency', 'bank_commission_type'],
      ...[
        'bank_commission_description',
        'bank_counterparty_amount',
        'bank_counterparty_currency',
        'bank_external_commission',
      ],
      ...['bank_asset', 'bank_quantity', 'bank_price', 'ignored'],
    ],
    [
      ...['2026-03-10', '17:44:31', '2026-03-10', '19:44:31', 'Monobank', 'Black', '26201234', '-120.5'],
      ...['UAH', 'Coffee', 'T1'],
      ...['0012026', '0308', '77', 'R1'],
      ...['Done', 'Debit', 'Payment', 'Cafe', 'UA99', '-3', 'USD', '40.17', '4879.5', 'Food', '1.5', 'UAH'],
      ...['SHA', 'Card fee', '', '', '', '', '', '', 'No'],
    ],
    [
      ...['2026-03-11', '', '2026-03-11', '', 'Monobank', 'Black', '26201234', '-120.5', 'UAH', 'Coffee'],
      ...['', '', '', '', '', ''],
      ...['', '', '', '', '', '', '', '', '', '', '', '', '', '3762', 'USD', '17,67 USD, 4,06 USD', '', '', '', 'No'],
    ],
  ],
  'stocks.csv': [
    ['ticker', 'asset_class', 'currency', 'description', 'sync_symbol'],
    ['AAPL', 'Equities', 'USD', 'Apple', ''],
    ['BNDX', '', '', '', 'BNDX.MX'],
  ],
  'stock_prices.csv': [
    ['date', 'stock', 'close'],
    ['2026-03-10', 'AAPL', '150.5'],
    ['2026-03-11', 'AAPL', '151'],
    ['2026-03-10', 'BNDX', '49.16'],
  ],
  'expenses.csv': [
    [
      ...['date', 'institution', 'account', 'account_number', 'original_amount', 'original_currency'],
      ...['category', 'mandatory', 'regular', 'subscription', 'description'],
    ],
    ['2026-03-10', '', '', '', '80', 'EUR', 'Food', 'Yes', 'No', 'No', 'Bills, utilities'],
    ['2026-03-11', 'Monobank', 'Black', '26201234', '12.5', 'UAH', 'Unknown', 'No', 'No', 'Yes', ''],
  ],
  'incomes.csv': [
    [
      ...['date', 'institution', 'account', 'account_number', 'original_amount', 'original_currency'],
      ...['category', 'passive', 'description'],
    ],
    ['2026-03-01', 'Binance', 'Euro', '', '1600', 'EUR', 'Salary', 'No', 'March'],
  ],
  'dividends.csv': [
    [
      ...['date', 'broker', 'account', 'account_number', 'stock', 'original_amount', 'original_currency'],
      'description',
    ],
    ['2026-03-05', 'IBKR', 'Main', '', 'AAPL', '3.2', 'USD', ''],
  ],
  'investments.csv': [
    ['date', 'broker', 'stock', 'operation', 'quantity', 'original_amount', 'original_currency', 'description'],
    ['2026-03-04', 'IBKR', 'AAPL', 'Buy', '2', '301', 'USD', 'First'],
    ['2026-03-07', 'IBKR', 'BNDX', 'Sell', '0.5', '25', 'EUR', ''],
  ],
  'crypto-investments.csv': [
    ['date', 'exchange', 'asset', 'operation', 'quantity', 'original_amount', 'original_currency', 'description'],
    ['2026-03-14', 'Binance', 'USDT', 'Buy', '102.12345678', '94.97', 'EUR', 'Bought'],
  ],
  'taxes.csv': [
    [
      ...['date', 'institution', 'account', 'account_number', 'external', 'original_amount'],
      ...['original_currency', 'country', 'type', 'base', 'withheld', 'year', 'description'],
    ],
    ['2026-02-01', '', '', '', 'No', '96', 'EUR', 'UA', 'Tax', 'Incomes', 'Yes', '2025', 'Q4'],
  ],
  'commissions.csv': [
    [
      ...['date', 'original_amount', 'original_currency', 'type', 'investment', 'withheld', 'institution'],
      ...['account', 'account_number', 'external', 'description'],
    ],
    ['2026-03-06', '1', 'USD', 'Broker', 'Yes', 'Yes', 'IBKR', 'Main', '', 'No', 'Trade'],
  ],
  'balances.csv': [
    ['date', 'institution', 'account', 'account_number', 'original_amount', 'original_currency', 'description'],
    ['2026-03-12', 'Monobank', 'Black', '26201234', '5000', 'UAH', ''],
  ],
  'transfers.csv': [
    [
      'type',
      'from_institution',
      'from_account',
      'from_account_number',
      'sent_date',
      'sent_amount',
      'sent_currency',
      'sent_description',
      'to_institution',
      'to_account',
      'to_account_number',
      'received_date',
      'received_amount',
      'received_currency',
      'received_description',
    ],
    [...['Atm', 'Monobank', 'Black', '26201234', '2026-03-13', '2000', 'UAH', 'Cash'], ...['', '', '', '', '', '', '']],
    [
      ...['Fx', 'Binance', 'Euro', '', '2026-03-14', '95.5', 'EUR', ''],
      ...['Monobank', 'Black', '26201234', '2026-03-14', '4300', 'UAH', 'Exchanged'],
    ],
  ],
};

/** Stores `DATA` through the import of every table; fails the test when a row is rejected. */
export function fill(services: Services): void {
  const tables = [
    ['rates.csv', services.rates],
    ['categories.csv', services.categories],
    ['income-categories.csv', services.incomeCategories],
    ['crypto-currencies.csv', services.cryptoCurrencies],
    ['institutions.csv', services.institutions],
    ['accounts.csv', services.accounts],
    ['cards.csv', services.cards],
    ['transactions.csv', services.transactions],
    ['stocks.csv', services.stocks],
    ['stock_prices.csv', services.stockPrices],
    ['expenses.csv', services.expenses],
    ['incomes.csv', services.incomes],
    ['dividends.csv', services.dividends],
    ['investments.csv', services.investments],
    ['crypto-investments.csv', services.cryptoInvestments],
    ['taxes.csv', services.taxes],
    ['commissions.csv', services.commissions],
    ['balances.csv', services.balances],
    ['transfers.csv', services.transfers],
  ] as const;
  for (const [file, service] of tables) {
    const result = service.import(DATA[file]);
    if (result.failed > 0) throw new Error(`${file}: ${JSON.stringify(result.failedRows)}`);
  }
}
