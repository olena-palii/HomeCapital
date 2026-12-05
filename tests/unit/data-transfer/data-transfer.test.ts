import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { DATA_TRANSFER_TABLES as TABLES } from '@services';
import { unwrap } from '../helpers';
import {
  DATA,
  FILES,
  LINK_FILES,
  dataFolder,
  filesOf,
  fill,
  newFolder,
  newDataTransferServices,
  readCsv,
  writeCsv,
} from './helpers';

describe('DataTransferService.exportAll', () => {
  it('writes categories.csv with the stored categories into the chosen folder', async () => {
    const folder = newFolder();
    const services = newDataTransferServices(folder);
    services.categories.import([
      ['name', 'mandatory', 'regular', 'color', 'icon'],
      ['Food', 'yes', 'no', '#6fd2cf', 'pizza'],
      ['Taxes', 'yes', 'yes', '#a6a6a4', ''],
    ]);

    unwrap(await services.dataTransfer.exportAll());

    expect(readCsv(folder, 'categories.csv')).toEqual([
      ['name', 'mandatory', 'regular', 'color', 'icon'],
      ['Food', 'Yes', 'No', '#6fd2cf', 'pizza'],
      ['Taxes', 'Yes', 'Yes', '#a6a6a4', 'tag'],
    ]);
  });

  it('writes a file for every table, and reports the folder and the number of rows per table', async () => {
    const folder = newFolder();
    const services = newDataTransferServices(folder);
    fill(services);

    const result = unwrap(await services.dataTransfer.exportAll());

    expect(filesOf(folder)).toEqual([...FILES, ...LINK_FILES].sort());
    expect(result).toEqual({
      saved: true,
      path: folder,
      rows: {
        rates: 2,
        categories: 2,
        incomeCategories: 3,
        cryptoCurrencies: 1,
        institutions: 3,
        accounts: 3,
        statements: 1,
        transactions: 2,
        stocks: 2,
        stockPrices: 3,
        expenses: 2,
        incomes: 1,
        dividends: 1,
        investments: 2,
        cryptoInvestments: 1,
        taxes: 1,
        commissions: 1,
        balances: 1,
        transfers: 2,
      },
    });
  });

  it('writes only the columns the import of the table reads: no converted amount or currency', async () => {
    const folder = newFolder();
    const services = newDataTransferServices(folder);
    fill(services);

    await services.dataTransfer.exportAll();

    expect(readCsv(folder, 'expenses.csv')[0]).toEqual([
      'date',
      'institution',
      'account_type',
      'account',
      'last_four',
      'original_amount',
      'original_currency',
      'category',
      'mandatory',
      'regular',
      'subscription',
      'description',
    ]);
    expect(readCsv(folder, 'rates.csv')[0]).toEqual(['date', 'from_currency', 'to_currency', 'rate']);
    expect(readCsv(folder, 'institutions.csv')[0]).toEqual(['code', 'name', 'kind']);
    expect(readCsv(folder, 'stock_prices.csv')).toEqual(DATA['stock_prices.csv']);
  });

  it('writes a header-only file for an empty table', async () => {
    const folder = newFolder();
    const services = newDataTransferServices(folder);

    const result = unwrap(await services.dataTransfer.exportAll());

    expect(readCsv(folder, 'taxes.csv')).toEqual([
      [
        ...['date', 'institution', 'account_type', 'account', 'last_four', 'external', 'original_amount'],
        ...['original_currency', 'country', 'type', 'withheld', 'year', 'description'],
      ],
    ]);
    expect(result).toMatchObject({ rows: { taxes: 0 } });
  });

  it('overwrites a file of the same name and leaves other files of the folder alone', async () => {
    const folder = newFolder();
    writeFileSync(path.join(folder, 'categories.csv'), 'old');
    writeFileSync(path.join(folder, 'notes.txt'), 'mine');
    const services = newDataTransferServices(folder);

    await services.dataTransfer.exportAll();

    expect(readCsv(folder, 'categories.csv')[0]).toEqual(['name', 'mandatory', 'regular', 'color', 'icon']);
    expect(readFileSync(path.join(folder, 'notes.txt'), 'utf8')).toBe('mine');
  });

  it('answers saved false and writes nothing when the folder dialog is canceled', async () => {
    const services = newDataTransferServices(null);

    expect(await services.dataTransfer.exportAll()).toEqual({ ok: true, data: { saved: false } });
  });

  it('answers an issue that names the file when a file cannot be written', async () => {
    const folder = newFolder();
    // A folder of the same name cannot be written as a file.
    mkdirSync(path.join(folder, 'accounts.csv'));
    const services = newDataTransferServices(folder);

    const result = await services.dataTransfer.exportAll();

    expect(result).toEqual({
      ok: false,
      issues: [{ message: expect.stringMatching(/^Cannot write accounts\.csv: /) as string }],
    });
  });
});

describe('DataTransferService.importAll', () => {
  it('imports categories.csv of the chosen folder and reports its counts', async () => {
    const folder = newFolder();
    writeCsv(folder, 'categories.csv', DATA['categories.csv']);
    const services = newDataTransferServices(folder);

    const result = unwrap(await services.dataTransfer.importAll());

    expect(services.categories.list({ sortBy: 'id', sortOrder: 'asc' }).items.map((c) => c.name)).toEqual([
      'Food',
      'Taxes',
    ]);
    expect(result).toMatchObject({
      opened: true,
      path: folder,
      tables: { categories: { imported: 2, duplicates: 0, failed: 0 } },
    });
  });

  it('imports every table of an exported folder into an empty database, and a second export gives the same files', async () => {
    const first = newFolder();
    const source = newDataTransferServices(first);
    fill(source);
    await source.dataTransfer.exportAll();
    const second = newFolder();
    let folder = first;
    const services = newDataTransferServices(first, () => folder);

    const result = unwrap(await services.dataTransfer.importAll());
    folder = second;
    await services.dataTransfer.exportAll();

    expect(result).toMatchObject({
      tables: Object.fromEntries(TABLES.map((table) => [table, { failed: 0, duplicates: 0 }])),
    });
    for (const file of FILES) {
      expect(readCsv(second, file), file).toEqual(readCsv(first, file));
      expect(readCsv(second, file), file).toEqual(DATA[file]);
    }
  });

  it('gives the transactions back on the same accounts and the statements as they were, adding none', async () => {
    const first = newFolder();
    const source = newDataTransferServices(first);
    fill(source);
    await source.dataTransfer.exportAll();
    const services = newDataTransferServices(first);

    const result = unwrap(await services.dataTransfer.importAll());

    expect(result).toMatchObject({
      tables: { statements: { imported: 1, failed: 0 }, transactions: { imported: 2, failed: 0 } },
    });
    const black = services.accounts.choices().find((account) => account.name === 'Black');
    expect(services.transactions.list().items.map((item) => [item.account_id, item.bank_description])).toEqual([
      [black?.id, 'Coffee'],
      [black?.id, 'Coffee'],
    ]);
    expect(unwrap(services.statements.export({}, ['account', 'file_name', 'period_from', 'period_to']))).toEqual([
      ['account', 'file_name', 'period_from', 'period_to'],
      ['Black', 'march.csv', '2026-03-01', '2026-03-31'],
    ]);
  });

  it('adds nothing when the exported transactions are imported again', () => {
    const services = newDataTransferServices(null);
    fill(services);
    const file = unwrap(
      services.transactions.export({ sortBy: 'id', sortOrder: 'asc' }, [...DATA['transactions.csv'][0]] as never[]),
    );

    const again = services.transactions.import(file);

    expect([again.imported, again.duplicates, again.updated, again.changed, again.failed]).toEqual([0, 2, 0, 0, 0]);
    expect(services.transactions.list().total).toBe(2);
  });

  it('gives External taxes and commissions back as External', async () => {
    const folder = newFolder();
    const source = newDataTransferServices(folder);
    const values = { date: '2026-03-10', original_amount: 20, original_currency: 'EUR' };
    unwrap(source.taxes.create({ ...values, external: true }));
    unwrap(source.taxes.create(values));
    unwrap(source.commissions.create({ ...values, external: true }));
    await source.dataTransfer.exportAll();
    const services = newDataTransferServices(folder);

    const result = unwrap(await services.dataTransfer.importAll());

    expect(result).toMatchObject({ tables: { taxes: { imported: 2, failed: 0 }, commissions: { imported: 1 } } });
    const external = (rows: { external: boolean }[]) => rows.map((row) => row.external).sort();
    expect(external(services.taxes.list().items)).toEqual([false, true]);
    expect(external(services.commissions.list().items)).toEqual([true]);
  });

  it('gives a tax return back with its negative amount', async () => {
    const folder = newFolder();
    const source = newDataTransferServices(folder);
    unwrap(source.taxes.create({ date: '2026-03-10', original_amount: -80, original_currency: 'EUR', type: 'social' }));
    await source.dataTransfer.exportAll();
    const services = newDataTransferServices(folder);

    const result = unwrap(await services.dataTransfer.importAll());

    expect(result).toMatchObject({ tables: { taxes: { imported: 1, failed: 0 } } });
    expect(services.taxes.list().items).toMatchObject([{ original_amount: -80, type: 'social' }]);
  });

  it('writes the links of the fees by the row numbers of both ends, and an import into an empty database makes them again', async () => {
    const first = newFolder();
    const source = newDataTransferServices(first);
    fill(source);
    const one = (service: { list(options: object): { items: { id: number }[] } }) =>
      service.list({ sortBy: 'id', sortOrder: 'asc', size: 100 }).items.map((row) => row.id);
    const [trade] = one(source.commissions);
    const cash = unwrap(
      source.commissions.create({ date: '2026-03-13', original_amount: 20, original_currency: 'UAH', type: 'atm' }),
    );
    unwrap(source.fees.link('commissions', [trade], 'investments', one(source.investments)[0]));
    unwrap(source.fees.link('commissions', [cash.id], 'transfers', one(source.transfers)[1]));
    const exchange = unwrap(
      source.commissions.create({ date: '2026-03-14', original_amount: 0.1, original_currency: 'EUR' }),
    );
    unwrap(source.fees.link('commissions', [exchange.id], 'crypto_investments', one(source.cryptoInvestments)[0]));
    unwrap(source.fees.link('taxes', one(source.taxes), 'incomes', one(source.incomes)[0]));
    await source.dataTransfer.exportAll();

    expect(readCsv(first, 'refs_commissions.csv')).toEqual([
      ['commission_row', 'record', 'record_row'],
      ['1', 'investments', '1'],
      ['2', 'transfers', '2'],
      ['3', 'crypto_investments', '1'],
    ]);
    expect(readCsv(first, 'refs_taxes.csv')).toEqual([
      ['tax_row', 'record', 'record_row'],
      ['1', 'incomes', '1'],
    ]);

    const second = newFolder();
    let folder = first;
    const services = newDataTransferServices(first, () => folder);
    const result = unwrap(await services.dataTransfer.importAll());
    expect(result).toMatchObject({
      links: { commissions: { linked: 3, failed: 0 }, taxes: { linked: 1, failed: 0 } },
    });
    expect(result).not.toHaveProperty('tables.commissions.ids');
    const records = services.commissions
      .list({ sortBy: 'id', sortOrder: 'asc' })
      .items.map((row) => [row.record?.table, row.record?.label]);
    expect(records).toEqual([
      ['investments', 'AAPL Buy'],
      ['transfers', 'Binance - Euro -> Monobank - Black •• 1234'],
      ['crypto_investments', 'USDT Buy'],
    ]);
    folder = second;
    await services.dataTransfer.exportAll();
    for (const file of LINK_FILES) expect(readCsv(second, file), file).toEqual(readCsv(first, file));
  });

  it('writes the links of refunds by the row numbers of both ends, an import into an empty database makes them again, and a link of no stored row is counted as failed', async () => {
    const first = newFolder();
    const source = newDataTransferServices(first);
    const tax = (original_amount: number) =>
      unwrap(source.taxes.create({ date: '2026-03-10', original_amount, original_currency: 'EUR', type: 'social' }));
    const [paid, back] = [tax(100), tax(-30)];
    tax(-5);
    unwrap(source.refunds.link('taxes', back.id, paid.id));
    await source.dataTransfer.exportAll();

    expect(readCsv(first, 'refs_refunds.csv')).toEqual([
      ['table', 'refund_row', 'original_row'],
      ['taxes', '2', '1'],
    ]);

    writeCsv(first, 'refs_refunds.csv', [
      ...readCsv(first, 'refs_refunds.csv'),
      ['taxes', '3', '9'],
      ['transfers', '1', '1'],
    ]);
    const services = newDataTransferServices(first);
    const result = unwrap(await services.dataTransfer.importAll());

    expect(result).toMatchObject({ links: { refunds: { linked: 1, failed: 2 } } });
    expect(services.taxes.list({ sortBy: 'id', sortOrder: 'asc' }).items.map((row) => row.refund_of_id)).toEqual([
      null,
      1,
      null,
    ]);
  });

  it('a link that names no stored row or no table of records is counted as failed, and the others are made', async () => {
    const folder = dataFolder();
    writeCsv(folder, 'refs_commissions.csv', [
      ['commission_row', 'record', 'record_row'],
      ['1', 'investments', '2'],
      ['1', 'stocks', '1'],
      ['5', 'investments', '1'],
      ['1', 'investments', '9'],
      ['', 'investments', '1'],
    ]);
    // The second investment of the folder fails, so its row is not stored.
    const investments = DATA['investments.csv'];
    writeCsv(folder, 'refs_taxes.csv', [
      ['tax_row', 'record', 'record_row'],
      ['1', 'investments', '2'],
      ['1', 'investments', '3'],
    ]);
    writeCsv(folder, 'investments.csv', [...investments, ['2026-03-08', 'IBKR', 'AAPL', 'hold', '1', '1', 'USD', '']]);
    const services = newDataTransferServices(folder);

    const result = unwrap(await services.dataTransfer.importAll());

    expect(result).toMatchObject({
      tables: { investments: { imported: 2, failed: 1 } },
      links: { commissions: { linked: 1, failed: 4 }, taxes: { linked: 1, failed: 1 } },
    });
    expect(services.commissions.list().items[0].record).toMatchObject({ table: 'investments', label: 'BNDX Sell' });
    expect(services.taxes.list().items[0].record).toMatchObject({ table: 'investments', label: 'BNDX Sell' });
  });

  it('imports the accounts of several banks without a code, with their currency, type, digits, and status', async () => {
    const first = newFolder();
    const institutions = [
      ['code', 'name', 'kind'],
      ['', 'Monobank', 'Bank'],
      ['', 'Privatbank', 'Bank'],
      ['IBKR', 'Interactive Brokers', 'Broker'],
      ['', 'Wise', 'Bank'],
    ];
    const accounts = [
      ['institution', 'name', 'currency', 'type', 'last_four', 'status'],
      ['Monobank', 'Black', 'UAH', 'Card', '1234', 'Active'],
      ['Cash', 'Home', 'Multi-currency', 'Account', '', 'Active'],
      ['Monobank', 'Black', 'UAH', 'Card', '7777', 'Closed'],
      ['IBKR', 'Cash', 'USD', 'Account', '', 'Active'],
      ['Privatbank', 'Euro', 'Multi-currency', 'Account', '', 'Active'],
      ['Wise', 'Personal', 'Multi-currency', 'Card', '9089', 'Closed'],
    ];
    const balances = [
      [...DATA['balances.csv'][0]],
      ['2026-03-12', 'Monobank', 'Black', 'Card', '7777', '5000', 'UAH', ''],
      ['2026-03-12', 'Wise', 'Personal', 'Card', '9089', '10', 'EUR', ''],
      ['2026-03-12', 'Privatbank', 'Euro', 'Account', '', '20', 'EUR', ''],
    ];
    writeCsv(first, 'institutions.csv', institutions);
    writeCsv(first, 'accounts.csv', accounts);
    writeCsv(first, 'balances.csv', balances);
    const second = newFolder();
    let folder = first;
    const services = newDataTransferServices(first, () => folder);

    const result = unwrap(await services.dataTransfer.importAll());
    folder = second;
    await services.dataTransfer.exportAll();

    expect(result).toMatchObject({
      tables: {
        institutions: { imported: 4, failed: 0, duplicates: 0 },
        accounts: { imported: 6, failed: 0, duplicates: 0 },
        balances: { imported: 3, failed: 0, duplicates: 0, created: {} },
      },
    });
    expect(readCsv(second, 'institutions.csv')).toEqual(institutions);
    expect(readCsv(second, 'accounts.csv')).toEqual(accounts);
    expect(readCsv(second, 'balances.csv')).toEqual(balances);
  });

  it('skips a table whose file is missing and gives it no entry in the result', async () => {
    const folder = dataFolder();
    rmSync(path.join(folder, 'rates.csv'));
    const services = newDataTransferServices(folder);

    const result = unwrap(await services.dataTransfer.importAll());

    expect(result.opened && Object.keys(result.tables)).toEqual(TABLES.filter((table) => table !== 'rates'));
    expect(services.rates.list({}).total).toBe(0);
    expect(services.expenses.list({}).total).toBe(2);
  });

  it('keeps the stored rows and counts the rows of the files that are already stored as duplicates', async () => {
    const folder = dataFolder();
    const services = newDataTransferServices(folder);
    fill(services);
    services.taxes.import([
      ['date', 'original_amount', 'original_currency'],
      ['2026-01-05', '10', 'UAH'],
    ]);

    const result = unwrap(await services.dataTransfer.importAll());

    expect(result).toMatchObject({
      tables: {
        categories: { imported: 0, duplicates: 2 },
        expenses: { imported: 0, duplicates: 2 },
        taxes: { imported: 0, duplicates: 1 },
        balances: { imported: 0, duplicates: 1 },
      },
    });
    expect(services.taxes.list({}).total).toBe(2);
    expect(services.expenses.list({}).total).toBe(2);
  });

  it('reports the failed rows of a table and still imports the other tables', async () => {
    const folder = dataFolder();
    writeCsv(folder, 'incomes.csv', [...DATA['incomes.csv'], ['2026-13-40', '5', 'EUR', 'Salary', 'bad date']]);
    const services = newDataTransferServices(folder);

    const result = unwrap(await services.dataTransfer.importAll());

    expect(result).toMatchObject({
      tables: { incomes: { imported: 1, failed: 1 }, taxes: { imported: 1, failed: 0 } },
    });
    expect(services.incomes.list({}).total).toBe(1);
    expect(services.balances.list({}).total).toBe(1);
  });

  it('answers an issue for a folder with none of the files', async () => {
    const folder = newFolder();
    writeFileSync(path.join(folder, 'notes.txt'), 'mine');
    const services = newDataTransferServices(folder);

    expect(await services.dataTransfer.importAll()).toEqual({
      ok: false,
      issues: [{ message: `No data files found in ${folder}` }],
    });
  });

  it('answers opened false and changes nothing when the folder dialog is canceled', async () => {
    const services = newDataTransferServices(null);

    expect(await services.dataTransfer.importAll()).toEqual({ ok: true, data: { opened: false } });
    expect(services.categories.list({}).total).toBe(0);
  });
});

describe('DataTransferService.replaceAll', () => {
  /** Services that already store rows the folder does not have. */
  function withOtherRows(folder: string) {
    const services = newDataTransferServices(folder);
    services.rates.import([
      ['date', 'from_currency', 'to_currency', 'rate'],
      ['2026-01-05', 'PLN', 'UAH', '10.5'],
    ]);
    services.categories.import([['name'], ['Old category']]);
    services.incomeCategories.import([['name'], ['Old income']]);
    services.institutions.import([
      ['name', 'kind'],
      ['Old bank', 'bank'],
    ]);
    services.institutions.import([
      ['name', 'code', 'kind'],
      ['Old broker', 'OLD', 'broker'],
    ]);
    services.investments.import([
      ['date', 'broker', 'stock', 'operation', 'quantity', 'price', 'original_currency'],
      ['2026-01-05', 'OLD', 'OLD', 'buy', '1', '1', 'USD'],
    ]);
    services.accounts.import([
      ['institution', 'name'],
      ['Old bank', 'Old account'],
    ]);
    services.stocks.import([['ticker'], ['OLD']]);
    services.stockPrices.import([
      ['date', 'stock', 'close'],
      ['2026-01-05', 'OLD', '1'],
    ]);
    const record = [
      ['date', 'original_amount', 'original_currency'],
      ['2026-01-05', '10', 'UAH'],
    ];
    services.expenses.import([
      [...record[0], 'category'],
      [...record[1], 'Old category'],
    ]);
    services.incomes.import(record);
    services.taxes.import(record);
    services.commissions.import(record);
    services.balances.import([
      [...record[0], 'institution', 'account'],
      [...record[1], 'Old bank', 'Old account'],
    ]);
    return services;
  }

  it('deletes the stored rows of every table and imports the folder', async () => {
    const folder = dataFolder();
    const services = withOtherRows(folder);

    const result = unwrap(await services.dataTransfer.replaceAll());
    expect(result).toMatchObject({
      opened: true,
      path: folder,
      tables: Object.fromEntries(TABLES.map((table) => [table, { failed: 0, duplicates: 0 }])),
    });
    expect(
      services.categories
        .list({})
        .items.map((c) => c.name)
        .sort(),
    ).toEqual(['Food', 'Taxes']);
    expect(
      services.institutions
        .list({})
        .items.map((i) => i.name)
        .sort(),
    ).toEqual(['Binance', 'Interactive Brokers', 'Monobank']);
    expect(
      services.accounts
        .list({})
        .items.map((a) => `${a.name}:${a.type}`)
        .sort(),
    ).toEqual(['Black:card', 'Euro:account', 'Main:account']);
    expect(services.cryptoCurrencies.list({}).items.map((c) => [c.code, c.quantity])).toEqual([['USDT', 102.12345678]]);
    expect(
      services.cryptoInvestments.list({}).items.map((c) => [c.exchange, c.asset, c.price, c.original_amount]),
    ).toEqual([['Binance', 'USDT', 0.93, 94.97]]);
    expect(services.transfers.list({ type: ['fx'] }).items.map((t) => [t.sent_amount, t.received_currency])).toEqual([
      [95.5, 'UAH'],
    ]);
    expect(services.incomeCategories.list({}).items.map((c) => c.name)).toEqual(['Gift', 'Salary']);
    expect(services.expenses.list({}).total).toBe(2);
    expect(services.incomes.list({}).items.map((i) => i.description)).toEqual(['March']);
    expect(services.taxes.list({}).items.map((t) => t.description)).toEqual(['Q4']);
    expect(services.commissions.list({}).items.map((c) => c.description)).toEqual(['Trade']);
    expect(services.balances.list({}).items.map((b) => b.original_amount)).toEqual([5000]);
    expect(services.dividends.list({}).total).toBe(1);
    expect(
      services.investments
        .list({ sortBy: 'date', sortOrder: 'asc' })
        .items.map((i) => [i.stock, i.operation, i.quantity, i.price, i.original_amount, i.description]),
    ).toEqual([
      ['AAPL', 'buy', 2, 150.5, 301, 'First'],
      ['BNDX', 'sell', 0.5, 50, 25, null],
    ]);
    expect(services.stocks.list({}).items.map((s) => [s.ticker, s.asset_class])).toEqual([
      ['AAPL', 'equities'],
      ['BNDX', null],
    ]);
    expect(
      services.stockPrices
        .list({ sortBy: 'close', sortOrder: 'asc' })
        .items.map((p) => [p.date, p.stock, p.close, p.origin]),
    ).toEqual([
      ['2026-03-10', 'BNDX', 49.16, 'imported'],
      ['2026-03-10', 'AAPL', 150.5, 'imported'],
      ['2026-03-11', 'AAPL', 151, 'imported'],
    ]);
  });

  it('deletes the stored prices also when the folder has no stock_prices.csv: they go with their stocks', async () => {
    const folder = dataFolder();
    rmSync(path.join(folder, 'stock_prices.csv'));
    const services = withOtherRows(folder);

    unwrap(await services.dataTransfer.replaceAll());

    expect(services.stockPrices.list({}).total).toBe(0);
  });

  it('keeps the stored rates when the folder has no rates.csv, and replaces them when it has', async () => {
    const folder = dataFolder();
    const services = withOtherRows(folder);

    unwrap(await services.dataTransfer.replaceAll());
    expect(
      services.rates
        .list({})
        .items.map((r) => r.from_currency)
        .sort(),
    ).toEqual(['EUR', 'USD']);

    services.rates.import([
      ['date', 'from_currency', 'to_currency', 'rate'],
      ['2026-01-05', 'PLN', 'UAH', '10.5'],
    ]);
    rmSync(path.join(folder, 'rates.csv'));
    unwrap(await services.dataTransfer.replaceAll());
    expect(
      services.rates
        .list({})
        .items.map((r) => r.from_currency)
        .sort(),
    ).toEqual(['EUR', 'PLN', 'USD']);
    expect(services.expenses.list({}).total).toBe(2);
  });

  it('keeps the built-in Unknown categories', async () => {
    const folder = dataFolder();
    const services = withOtherRows(folder);

    unwrap(await services.dataTransfer.replaceAll());

    // The expense of the file without a category is kept in Unknown, id 0.
    expect(services.expenses.list({}).items.map((e) => e.category_id)).toContain(0);
    expect(
      services.incomes.import([
        ['date', 'original_amount', 'original_currency'],
        ['2026-01-06', '1', 'UAH'],
      ]).failed,
    ).toBe(0);
  });

  it('deletes nothing when a file of the folder cannot be read', async () => {
    const folder = dataFolder();
    rmSync(path.join(folder, 'taxes.csv'));
    // A folder of the same name cannot be read as a file.
    mkdirSync(path.join(folder, 'taxes.csv'));
    const services = withOtherRows(folder);

    const result = await services.dataTransfer.replaceAll();

    expect(result).toEqual({
      ok: false,
      issues: [{ message: expect.stringMatching(/^Cannot read taxes\.csv: /) as string }],
    });
    expect(services.categories.list({}).items.map((c) => c.name)).toEqual(['Old category']);
    expect(services.taxes.list({}).total).toBe(1);
    expect(services.accounts.list({}).items.map((a) => a.name)).toEqual(['Old account']);
  });

  it('with a folder that has none of the files, deletes the stored rows of every table but rates', async () => {
    const folder = newFolder();
    const services = withOtherRows(folder);

    const result = unwrap(await services.dataTransfer.replaceAll());

    expect(result).toEqual({ opened: true, path: folder, tables: {}, links: {} });
    expect(services.categories.list({}).total).toBe(0);
    expect(services.institutions.list({}).items.map((i) => i.name)).not.toContain('Old bank');
    expect(services.accounts.list({}).total).toBe(0);
    expect(services.stocks.list({}).total).toBe(0);
    expect(services.expenses.list({}).total).toBe(0);
    expect(services.taxes.list({}).total).toBe(0);
    expect(services.balances.list({}).total).toBe(0);
    expect(services.rates.list({}).total).toBe(1);
  });

  it('answers opened false and deletes nothing when the folder dialog is canceled', async () => {
    const services = newDataTransferServices(null);
    services.categories.import([['name'], ['Old category']]);

    expect(await services.dataTransfer.replaceAll()).toEqual({ ok: true, data: { opened: false } });
    expect(services.categories.list({}).total).toBe(1);
  });
});
