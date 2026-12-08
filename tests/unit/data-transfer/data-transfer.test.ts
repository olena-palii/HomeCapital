import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { DATA_TRANSFER_TABLES as TABLES } from '@services';
import { unwrap } from '../helpers';
import { oneStep } from '../transactions/helpers';
import type { Services } from '@services';
import {
  DATA,
  FILES,
  dataFolder,
  exported,
  filesOf,
  fill,
  newFolder,
  newDataTransferServices,
  readCsv,
  writeCsv,
} from './helpers';

/** Imports a statement file of the account Black of Monobank with one row, and answers its statement import. */
function importBlackStatement(services: Services, transactionId: string): number {
  const mono = services.institutions.choices().find((institution) => institution.name === 'Monobank');
  const black = services.accounts.choices().find((account) => account.name === 'Black');
  return unwrap(
    services.transactions.importStatement(
      oneStep([
        ['date', 'original_amount', 'original_currency', 'bank_description', 'bank_transaction_id'],
        ['2026-03-12', '-40', 'UAH', 'Taxi', transactionId],
      ]),
      { institution_id: mono?.id as number, account_id: black?.id, file_name: `${transactionId}.csv` },
    ),
  ).statement_import_id as number;
}

describe('DataTransferService.exportAll', () => {
  it('writes categories.csv with the stored categories into the chosen folder, with headers in title case', async () => {
    const folder = newFolder();
    const services = newDataTransferServices(folder);
    services.categories.import([
      ['name', 'mandatory', 'regular', 'color', 'icon'],
      ['Food', 'yes', 'no', '#6fd2cf', 'pizza'],
      ['Taxes', 'yes', 'yes', '#a6a6a4', ''],
    ]);

    unwrap(await services.dataTransfer.exportAll());

    expect(readCsv(folder, 'categories.csv')).toEqual([
      ['Name', 'Mandatory', 'Regular', 'Color', 'Icon'],
      ['Food', 'Yes', 'No', '#6fd2cf', 'pizza'],
      ['Taxes', 'Yes', 'Yes', '#a6a6a4', 'tag'],
    ]);
  });

  it('writes a file for every table and no link files, and reports the folder and the number of rows per table', async () => {
    const folder = newFolder();
    const services = newDataTransferServices(folder);
    fill(services);
    const [commission] = services.commissions.list({}).items;
    unwrap(
      services.fees.link('commissions', [commission.id], 'investments', services.investments.list({}).items[0].id),
    );

    const result = unwrap(await services.dataTransfer.exportAll());

    expect(filesOf(folder)).toEqual([...FILES, 'statement_formats.json', 'rules.json'].sort());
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
        cards: 1,
        statements: 0,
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
      formats: 0,
      rules: 0,
    });
  });

  it('writes only the columns the import of the table reads: no converted amount or currency', async () => {
    const folder = newFolder();
    const services = newDataTransferServices(folder);
    fill(services);

    await services.dataTransfer.exportAll();

    expect(readCsv(folder, 'expenses.csv')[0]).toEqual([
      'Date',
      'Institution',
      'Account',
      'Account Number',
      'Original Amount',
      'Original Currency',
      'Category',
      'Mandatory',
      'Regular',
      'Subscription',
      'Description',
    ]);
    expect(readCsv(folder, 'rates.csv')[0]).toEqual(['Date', 'From Currency', 'To Currency', 'Rate']);
    expect(readCsv(folder, 'institutions.csv')[0]).toEqual(['Code', 'Name', 'Kind']);
    expect(readCsv(folder, 'stock_prices.csv')).toEqual(exported(DATA['stock_prices.csv']));
  });

  it('writes a header-only file for an empty table', async () => {
    const folder = newFolder();
    const services = newDataTransferServices(folder);

    const result = unwrap(await services.dataTransfer.exportAll());

    expect(readCsv(folder, 'taxes.csv')).toEqual([
      [
        ...['Date', 'Institution', 'Account', 'Account Number', 'External', 'Original Amount'],
        ...['Original Currency', 'Country', 'Type', 'Base', 'Withheld', 'Year', 'Description'],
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

    expect(readCsv(folder, 'categories.csv')[0]).toEqual(['Name', 'Mandatory', 'Regular', 'Color', 'Icon']);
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

  it('writes statements.csv with one row per import', async () => {
    const folder = newFolder();
    const services = newDataTransferServices(folder);
    fill(services);
    importBlackStatement(services, 'S1');
    importBlackStatement(services, 'S2');

    unwrap(await services.dataTransfer.exportAll());

    expect(readCsv(folder, 'statements.csv')).toEqual([
      [
        'Imported At',
        'File Name',
        'Institution',
        'Accounts',
        'Period From',
        'Period To',
        'Created',
        'Updated',
        'Changed',
      ],
      [
        '2026-03-15 12:00',
        'S1.csv',
        'Monobank',
        'Monobank - Black UAH 26••••1234',
        '2026-03-12',
        '2026-03-12',
        '1',
        '0',
        '0',
      ],
      [
        '2026-03-15 12:00',
        'S2.csv',
        'Monobank',
        'Monobank - Black UAH 26••••1234',
        '2026-03-12',
        '2026-03-12',
        '1',
        '0',
        '0',
      ],
    ]);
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
      tables: Object.fromEntries(
        TABLES.filter((table) => table !== 'statements').map((table) => [table, { failed: 0, duplicates: 0 }]),
      ),
    });
    for (const file of FILES) {
      expect(readCsv(second, file), file).toEqual(readCsv(first, file));
      expect(readCsv(second, file), file).toEqual(exported(DATA[file]));
    }
  });

  it('gives the transactions back on the same accounts, adding none', async () => {
    const first = newFolder();
    const source = newDataTransferServices(first);
    fill(source);
    await source.dataTransfer.exportAll();
    const services = newDataTransferServices(first);

    const result = unwrap(await services.dataTransfer.importAll());

    expect(result).toMatchObject({
      tables: { transactions: { imported: 2, failed: 0 } },
    });
    const black = services.accounts.choices().find((account) => account.name === 'Black');
    expect(services.transactions.list().items.map((item) => [item.account_id, item.bank_description])).toEqual([
      [black?.id, 'Coffee'],
      [black?.id, 'Coffee'],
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

  it('does not read statements.csv, and its transactions have no import', async () => {
    const folder = newFolder();
    const source = newDataTransferServices(folder);
    fill(source);
    importBlackStatement(source, 'S1');
    await source.dataTransfer.exportAll();
    const services = newDataTransferServices(folder);

    const result = unwrap(await services.dataTransfer.importAll());

    expect(result.opened && Object.keys(result.tables)).not.toContain('statements');
    expect(services.statementImports.list().total).toBe(0);
    const taxi = services.transactions.list({ search: 'Taxi' }).items[0];
    expect(services.transactions.history(taxi.id)).toEqual([]);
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

  it('Export All writes base in taxes.csv, and Import All reads it', async () => {
    const folder = newFolder();
    const source = newDataTransferServices(folder);
    unwrap(
      source.taxes.create({ date: '2026-03-10', original_amount: 20, original_currency: 'EUR', base: 'dividends' }),
    );
    await source.dataTransfer.exportAll();
    const [header, row] = readCsv(folder, 'taxes.csv');
    expect(row[header.indexOf('Base')]).toBe('Dividends');
    const services = newDataTransferServices(folder);

    unwrap(await services.dataTransfer.importAll());

    expect(services.taxes.list().items.map((tax) => tax.base)).toEqual(['dividends']);
  });

  it('Export All writes cards.csv and the numbers in accounts.csv, and Import All reads them', async () => {
    const folder = newFolder();
    const source = newDataTransferServices(folder);
    const mono = unwrap(source.institutions.create({ name: 'Monobank', kind: 'bank' }));
    const uah = unwrap(
      source.accounts.create({
        institution_id: mono.id,
        name: 'UAH',
        currency: 'UAH',
        iban: 'UA44 1234 5600 0000 0012 3456 0005',
      }),
    );
    unwrap(source.cards.create({ account_id: uah.id, name: 'Black', currency: 'UAH', last_four: '0727' }));
    await source.dataTransfer.exportAll();
    expect(readCsv(folder, 'accounts.csv')).toEqual([
      [
        'Institution',
        'Name',
        'Currency',
        'Account Number',
        'Iban',
        'Status',
        'Start Date',
        'Start Amount',
        'Start Currency',
      ],
      ['Monobank', 'UAH', 'UAH', '', 'UA44 1234 5600 0000 0012 3456 0005', 'Active', '', '', ''],
    ]);
    expect(readCsv(folder, 'cards.csv')).toEqual([
      ['Institution', 'Account', 'Account Number', 'Name', 'Currency', 'Last Four', 'Status'],
      ['Monobank', 'UAH', 'UA44 1234 5600 0000 0012 3456 0005', 'Black', 'UAH', '0727', 'Active'],
    ]);
    const services = newDataTransferServices(folder);

    const result = unwrap(await services.dataTransfer.importAll());

    expect(result).toMatchObject({ tables: { cards: { imported: 1, failed: 0 } } });
    expect(services.cards.list().items).toMatchObject([{ name: 'Black', last_four: '0727', currency: 'UAH' }]);
    expect(services.cards.list().items[0].account_id).toBe(services.accounts.list().items[0].id);
  });

  it('Export All writes the start balances in accounts.csv, Import All reads them, and Remove All Data deletes them', async () => {
    const folder = newFolder();
    const source = newDataTransferServices(folder);
    const wise = unwrap(source.institutions.create({ name: 'Wise', kind: 'bank' }));
    const startBalances = [
      { date: '2023-06-01', amount: 1200, currency: 'EUR' },
      { date: '2023-09-14', amount: -300.5, currency: 'USD' },
    ];
    unwrap(source.accounts.create({ institution_id: wise.id, name: 'Main', start_balances: startBalances }));
    const exported = unwrap(await source.dataTransfer.exportAll());
    expect(exported).toMatchObject({ rows: { accounts: 2 } });
    expect(readCsv(folder, 'accounts.csv').map((row) => row.slice(-3))).toEqual([
      ['Start Date', 'Start Amount', 'Start Currency'],
      ['2023-06-01', '1200', 'EUR'],
      ['2023-09-14', '-300.5', 'USD'],
    ]);
    const services = newDataTransferServices(folder);

    const result = unwrap(await services.dataTransfer.importAll());

    expect(result).toMatchObject({ tables: { accounts: { imported: 2, failed: 0 } } });
    expect(services.accounts.list().items.map((account) => account.start_balances)).toEqual([startBalances]);

    unwrap(services.dataTransfer.removeAll());
    unwrap(services.institutions.create({ name: 'Wise', kind: 'bank' }));
    // An account that takes the id of the removed one would list the start balances left behind.
    unwrap(await services.dataTransfer.importAll());
    unwrap(services.accounts.update(services.accounts.list().items[0].id, { start_balances: [] }));
    unwrap(services.dataTransfer.removeAll());
    unwrap(await services.dataTransfer.exportAll());
    expect(readCsv(folder, 'accounts.csv')).toHaveLength(1);
  });

  it('an import ignores link files of the folder and reports no links', async () => {
    const folder = dataFolder();
    writeCsv(folder, 'refs_commissions.csv', [
      ['commission_row', 'record', 'record_row'],
      ['1', 'investments', '1'],
    ]);
    writeCsv(folder, 'refs_taxes.csv', [
      ['tax_row', 'record', 'record_row'],
      ['1', 'incomes', '1'],
    ]);
    writeCsv(folder, 'refs_refunds.csv', [
      ['table', 'refund_row', 'original_row'],
      ['taxes', '1', '1'],
    ]);
    const services = newDataTransferServices(folder);

    const result = unwrap(await services.dataTransfer.importAll());

    expect(result).not.toHaveProperty('links');
    expect(result).toMatchObject({ tables: { commissions: { imported: 1, failed: 0 }, taxes: { imported: 1 } } });
    expect(services.commissions.list().items.map((row) => row.record)).toEqual([null]);
    expect(services.taxes.list().items.map((row) => row.record)).toEqual([null]);
  });

  it('fees and refunds of an exported folder are imported without their links', async () => {
    const first = newFolder();
    const source = newDataTransferServices(first);
    fill(source);
    const id = (service: { list(options: object): { items: { id: number }[] } }) =>
      service.list({ sortBy: 'id', sortOrder: 'asc' }).items[0].id;
    unwrap(source.fees.link('commissions', [id(source.commissions)], 'investments', id(source.investments)));
    const paid = unwrap(
      source.expenses.create({ date: '2026-03-12', original_amount: 30, original_currency: 'EUR', category_id: 0 }),
    );
    const back = unwrap(
      source.expenses.create({ date: '2026-03-13', original_amount: -10, original_currency: 'EUR', category_id: 0 }),
    );
    unwrap(source.refunds.link('expenses', back.id, paid.id));
    await source.dataTransfer.exportAll();
    const services = newDataTransferServices(first);

    const result = unwrap(await services.dataTransfer.importAll());

    expect(result).toMatchObject({ tables: { commissions: { imported: 1, failed: 0 }, expenses: { failed: 0 } } });
    expect(services.commissions.list().items.map((row) => row.record)).toEqual([null]);
    const refunds = services.expenses.list({ size: 100 }).items.filter((row) => row.original_amount < 0);
    expect(refunds.map((row) => [row.original_amount, row.refund_of_id])).toEqual([[-10, null]]);
  });

  it('imports the accounts of several banks without a code, with their currency, numbers, and status', async () => {
    const first = newFolder();
    const institutions = [
      ['code', 'name', 'kind'],
      ['', 'Monobank', 'Bank'],
      ['', 'Privatbank', 'Bank'],
      ['IBKR', 'Interactive Brokers', 'Broker'],
      ['', 'Wise', 'Bank'],
    ];
    const accounts = [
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
      ['Monobank', 'Black', 'UAH', '26201234', '', 'Active', '2024-01-01', '1500.5', 'UAH'],
      ['Cash', 'Home', 'Multi-currency', '', '', 'Active', '', '', ''],
      ['Monobank', 'Black', 'UAH', '', 'UA21 3223 1300 0000 0000 7777', 'Closed', '', '', ''],
      ['IBKR', 'Cash', 'USD', '', '', 'Active', '', '', ''],
      ['Privatbank', 'Euro', 'Multi-currency', '', '', 'Active', '', '', ''],
      ['Wise', 'Personal', 'Multi-currency', '5500119089/TESTUS33', '', 'Closed', '2023-06-01', '-20', 'EUR'],
    ];
    const balances = [
      [...DATA['balances.csv'][0]],
      ['2026-03-12', 'Monobank', 'Black', 'UA21 3223 1300 0000 0000 7777', '5000', 'UAH', ''],
      ['2026-03-12', 'Wise', 'Personal', '5500119089/TESTUS33', '10', 'EUR', ''],
      ['2026-03-12', 'Privatbank', 'Euro', '', '20', 'EUR', ''],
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
    expect(readCsv(second, 'institutions.csv')).toEqual(exported(institutions));
    expect(readCsv(second, 'accounts.csv')).toEqual(exported(accounts));
    expect(readCsv(second, 'balances.csv')).toEqual(exported(balances));
  });

  it('skips a table whose file is missing and gives it no entry in the result', async () => {
    const folder = dataFolder();
    rmSync(path.join(folder, 'rates.csv'));
    const services = newDataTransferServices(folder);

    const result = unwrap(await services.dataTransfer.importAll());

    expect(result.opened && Object.keys(result.tables)).toEqual(
      TABLES.filter((table) => table !== 'rates' && table !== 'statements'),
    );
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

describe('DataTransferService: statement formats', () => {
  /** Stores the format of this name for the card Black of Monobank. */
  function addFormat(services: Services, name: string, header = ['Date', 'Amount']) {
    const mono = services.institutions.choices().find((institution) => institution.name === 'Monobank');
    const black = services.accounts.choices().find((account) => account.name === 'Black');
    return unwrap(
      services.statementFormats.create({
        name,
        institution_id: mono?.id as number,
        account: String(black?.id),
        header,
        steps: [
          {
            name: 'Cards',
            filters: [],
            columns: { Date: 'date', Amount: 'original_amount' },
            fixed: {},
            sign: 'as-is',
          },
        ],
      }),
    );
  }

  it('Export All writes statement_formats.json, and Import All reads it after the accounts, skipping stored names', async () => {
    const first = newFolder();
    const services = newDataTransferServices(first);
    fill(services);
    addFormat(services, 'Card');
    addFormat(services, 'Savings');
    expect(unwrap(await services.dataTransfer.exportAll())).toMatchObject({ formats: 2 });
    const file = JSON.parse(readFileSync(path.join(first, 'statement_formats.json'), 'utf8')) as {
      formats: { name: string }[];
    };
    expect(file.formats.map((format) => format.name)).toEqual(['Card', 'Savings']);

    const other = newDataTransferServices(first);
    other.institutions.import(DATA['institutions.csv']);
    other.accounts.import(DATA['accounts.csv']);
    addFormat(other, 'card', ['Date', 'Amount', 'Kept']);
    const result = unwrap(await other.dataTransfer.importAll());
    expect(result).toMatchObject({ formats: { ok: true, data: { imported: 1, replaced: 0, existing: ['Card'] } } });
    expect(other.statementFormats.all().map((format) => [format.name, format.header])).toEqual([
      ['card', ['Date', 'Amount', 'Kept']],
      ['Savings', ['Date', 'Amount']],
    ]);
  });

  it('Import All reads the formats after the cards, so a format keeps its card', async () => {
    const folder = newFolder();
    const source = newDataTransferServices(folder);
    const mono = unwrap(source.institutions.create({ name: 'Monobank', kind: 'bank' }));
    const uah = unwrap(source.accounts.create({ institution_id: mono.id, name: 'UAH', currency: 'UAH' }));
    const black = unwrap(
      source.cards.create({ account_id: uah.id, name: 'Black', currency: 'UAH', last_four: '0727' }),
    );
    unwrap(
      source.statementFormats.create({
        name: 'Black',
        institution_id: mono.id,
        account: String(uah.id),
        card: String(black.id),
        header: ['Date', 'Amount'],
        steps: [
          {
            name: 'Cards',
            filters: [],
            columns: { Date: 'date', Amount: 'original_amount' },
            fixed: {},
            sign: 'as-is',
          },
        ],
      }),
    );
    await source.dataTransfer.exportAll();
    const services = newDataTransferServices(folder);

    const result = unwrap(await services.dataTransfer.importAll());

    expect(result).toMatchObject({ formats: { ok: true, data: { imported: 1 } } });
    const card = services.cards.list().items[0];
    expect(services.statementFormats.all()).toMatchObject([{ name: 'Black', card: String(card.id) }]);
  });

  it('Remove All Data deletes the formats', () => {
    const services = newDataTransferServices(null);
    fill(services);
    addFormat(services, 'Card');

    unwrap(services.dataTransfer.removeAll());

    expect(services.statementFormats.all()).toEqual([]);
    expect(services.institutions.choices().map((institution) => institution.name)).toEqual(['Cash']);
  });
});

describe('DataTransferService.removeAll', () => {
  it('deletes the stored rows of every table, rates included', async () => {
    const folder = newFolder();
    const services = newDataTransferServices(folder);
    fill(services);

    unwrap(services.dataTransfer.removeAll());

    const result = unwrap(await services.dataTransfer.exportAll());
    expect(result).toEqual({
      saved: true,
      path: folder,
      rows: Object.fromEntries(TABLES.map((table) => [table, 0])),
      formats: 0,
      rules: 0,
    });
  });

  it('deletes the imports and keeps no transaction of them', () => {
    const services = newDataTransferServices(null);
    fill(services);
    importBlackStatement(services, 'S1');

    unwrap(services.dataTransfer.removeAll());

    expect(services.statementImports.list().total).toBe(0);
    expect(services.statements.list().total).toBe(0);
    expect(services.transactions.list().total).toBe(0);
  });

  it('keeps the built-in Cash institution and the Unknown categories', () => {
    const services = newDataTransferServices(null);
    fill(services);

    unwrap(services.dataTransfer.removeAll());

    expect(services.institutions.get(0)).toMatchObject({ name: 'Cash' });
    expect(services.categories.get(0)).toMatchObject({ name: 'Unknown' });
    expect(services.incomeCategories.get(0)).toMatchObject({ name: 'Unknown' });
  });

  it('keeps the currencies and which of them are default', () => {
    const services = newDataTransferServices(null);
    fill(services);
    const gbp = services.currencies.list({ search: 'GBP' }).items.find((c) => c.code === 'GBP')!;
    services.currencies.favorite(gbp.id);
    const currencies = () => services.currencies.list({ size: 1000 }).items.map((c) => [c.code, c.default]);
    const before = currencies();

    unwrap(services.dataTransfer.removeAll());

    expect(currencies()).toEqual(before);
    expect(before).toContainEqual(['GBP', true]);
  });

  it('takes a snapshot before it deletes', () => {
    const seen: number[] = [];
    const services = newDataTransferServices(null, undefined, () => seen.push(services.expenses.list({}).total));
    fill(services);

    unwrap(services.dataTransfer.removeAll());

    expect(seen).toEqual([2]);
    expect(services.expenses.list({}).total).toBe(0);
  });

  it('deletes nothing when the snapshot fails', () => {
    const services = newDataTransferServices(null, undefined, () => {
      throw new Error('disk full');
    });
    fill(services);

    expect(services.dataTransfer.removeAll()).toEqual({
      ok: false,
      issues: [{ message: 'The snapshot failed: disk full' }],
    });
    expect(services.expenses.list({}).total).toBe(2);
    expect(services.rates.list({}).total).toBe(2);
  });

  it('adds no seed data: every table is empty after it', () => {
    const services = newDataTransferServices(null);
    fill(services);

    unwrap(services.dataTransfer.removeAll());

    expect(services.rates.list({}).total).toBe(0);
    expect(services.categories.list({}).items.map((c) => c.name)).toEqual([]);
    expect(services.incomeCategories.list({}).items.map((c) => c.name)).toEqual([]);
    expect(services.institutions.list({}).items.map((i) => i.name)).toEqual([]);
  });
});

describe('DataTransferService and the records made of transactions', () => {
  it('Export All writes bank_date and bank_time in transactions.csv, and Import All reads date and time as they are', async () => {
    const folder = newFolder();
    const source = newDataTransferServices(folder);
    fill(source);
    await source.dataTransfer.exportAll();

    const [header, first] = readCsv(folder, 'transactions.csv');
    expect(header.slice(0, 4)).toEqual(['Date', 'Time', 'Bank Date', 'Bank Time']);
    expect(first.slice(0, 4)).toEqual(['2026-03-10', '17:44:31', '2026-03-10', '19:44:31']);

    const services = newDataTransferServices(folder);
    unwrap(await services.dataTransfer.importAll());
    expect(
      services.transactions
        .list({ sortBy: 'id', sortOrder: 'asc' })
        .items.map(({ date, time, bank_date, bank_time }) => [date, time, bank_date, bank_time]),
    ).toEqual([
      ['2026-03-10', '17:44:31', '2026-03-10', '19:44:31'],
      ['2026-03-11', null, '2026-03-11', null],
    ]);
  });

  it('Export All writes ignored in transactions.csv, and Import All reads it and links nothing', async () => {
    const folder = newFolder();
    const source = newDataTransferServices(folder);
    fill(source);
    const [first, second] = source.transactions.list({ sortBy: 'id', sortOrder: 'asc' }).items;
    unwrap(source.transactions.ignore([first.id]));
    const food = unwrap(source.categories.create({ name: 'Groceries' }));
    unwrap(source.transactionLinks.create(second.id, 'expenses', { original_amount: 120.5, category_id: food.id }));
    await source.dataTransfer.exportAll();

    const ignored = readCsv(folder, 'transactions.csv').map((cells) => cells[cells.length - 1]);
    expect(ignored.slice(0, 3)).toEqual(['Ignored', 'Yes', 'No']);

    const services = newDataTransferServices(folder);
    unwrap(await services.dataTransfer.importAll());
    expect(
      services.transactions
        .list({ sortBy: 'id', sortOrder: 'asc', currency: 'EUR' })
        .items.map((item) => [item.status, item.records]),
    ).toEqual([
      ['ignored', 0],
      ['pending', 0],
    ]);
    expect(services.expenses.list({ transaction: true }).total).toBe(0);
    expect(services.expenses.list({}).items.some((item) => item.original_amount === 120.5)).toBe(true);
  });

  it('Remove All Data deletes linked records and their transactions', () => {
    const services = newDataTransferServices(null);
    fill(services);
    const [transaction] = services.transactions.list({}).items;
    const food = unwrap(services.categories.create({ name: 'Groceries' }));
    unwrap(
      services.transactionLinks.create(transaction.id, 'expenses', { original_amount: 120.5, category_id: food.id }),
    );

    unwrap(services.dataTransfer.removeAll());

    expect(services.transactions.list({}).total).toBe(0);
    expect(services.expenses.list({}).total).toBe(0);
  });
});

describe('DataTransferService: rules', () => {
  /** Stores the rule Food at Monobank: the institution Monobank and the account Black, an expense of Food. */
  function addRule(services: Services) {
    const id = (name: string, items: { id: number; name: string }[]) =>
      items.find((item) => item.name === name)?.id as number;
    return unwrap(
      services.rules.create({
        name: 'Food at Monobank',
        conditions: [
          { field: 'institution', operator: 'is one of', values: [id('Monobank', services.institutions.choices())] },
          { field: 'account', operator: 'is one of', values: [id('Black', services.accounts.choices())] },
        ],
        results: [{ action: 'create', table: 'expenses', category_id: id('Food', services.categories.choices()) }],
        level: 'sure',
      }),
    );
  }

  it('Export All writes rules.json, and Import All reads it after the categories, the institutions, and the accounts', async () => {
    const folder = newFolder();
    const source = newDataTransferServices(folder);
    fill(source);
    addRule(source);
    expect(unwrap(await source.dataTransfer.exportAll())).toMatchObject({ rules: 1 });
    const file = JSON.parse(readFileSync(path.join(folder, 'rules.json'), 'utf8')) as { name: string }[];
    expect(file.map((rule) => rule.name)).toEqual(['Food at Monobank']);
    const services = newDataTransferServices(folder);

    const result = unwrap(await services.dataTransfer.importAll());

    expect(result).toMatchObject({ rules: { ok: true, data: { imported: 1, failed: [] } } });
    const [rule] = services.rules.list({}).items;
    const black = services.accounts.choices().find((account) => account.name === 'Black');
    expect(rule).toMatchObject({ name: 'Food at Monobank', result: 'Expense · Food', level: 'sure' });
    expect(rule.conditions[1]).toEqual({ field: 'account', operator: 'is one of', values: [black?.id] });
  });

  it('Remove All Data removes the rules', () => {
    const services = newDataTransferServices(null);
    fill(services);
    addRule(services);

    unwrap(services.dataTransfer.removeAll());

    expect(services.rules.list({}).total).toBe(0);
    expect(services.categories.choices().map((category) => category.name)).toEqual(['Unknown']);
  });
});
