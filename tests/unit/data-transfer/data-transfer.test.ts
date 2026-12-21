import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { createBackup, openDb, runMigrations } from '@db';
import { createServices, DATA_TRANSFER_TABLES as TABLES } from '@services';
import { unwrap } from '../helpers';
import { HEADER, oneStep, row } from '../transactions/helpers';
import { tempFolder } from '../db/files';
import { FakeRatesClient, NOW } from '../rates/helpers';
import type { Services } from '@services';
import { DATA, FILES, exported, filesOf, fill, newFolder, newDataTransferServices, readCsv } from './helpers';
import { connect as connectBank, setup as setupBank } from '../bank-connections/helpers';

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
        debts: 1,
      },
      formats: 0,
      rules: 7,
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
    const folderInThePlaceOfTheFile = path.join(folder, 'accounts.csv');
    mkdirSync(folderInThePlaceOfTheFile);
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

describe('DataTransferService.exportAll: what the files hold', () => {
  it('gives the files of a filled database as the rows of DATA, header in title case', async () => {
    const folder = newFolder();
    const source = newDataTransferServices(folder);
    fill(source);

    await source.dataTransfer.exportAll();

    for (const file of FILES) expect(readCsv(folder, file), file).toEqual(exported(DATA[file]));
  });

  it('writes External taxes and commissions with External set', async () => {
    const folder = newFolder();
    const source = newDataTransferServices(folder);
    const values = { date: '2026-03-10', original_amount: 20, original_currency: 'EUR' };
    unwrap(source.taxes.create({ ...values, external: true }));
    unwrap(source.taxes.create(values));
    unwrap(source.commissions.create({ ...values, external: true }));

    await source.dataTransfer.exportAll();

    const externals = (file: string) => {
      const [header, ...rows] = readCsv(folder, file);
      return rows.map((row) => row[header.indexOf('External')]).sort();
    };
    expect(externals('taxes.csv')).toEqual(['No', 'Yes']);
    expect(externals('commissions.csv')).toEqual(['Yes']);
  });

  it('writes a tax return with its negative amount', async () => {
    const folder = newFolder();
    const source = newDataTransferServices(folder);
    unwrap(source.taxes.create({ date: '2026-03-10', original_amount: -80, original_currency: 'EUR', type: 'social' }));

    await source.dataTransfer.exportAll();

    const [header, row] = readCsv(folder, 'taxes.csv');
    expect([row[header.indexOf('Original Amount')], row[header.indexOf('Type')]]).toEqual(['-80', 'Social']);
  });

  it('writes base in taxes.csv', async () => {
    const folder = newFolder();
    const source = newDataTransferServices(folder);
    unwrap(
      source.taxes.create({ date: '2026-03-10', original_amount: 20, original_currency: 'EUR', base: 'dividends' }),
    );

    await source.dataTransfer.exportAll();

    const [header, row] = readCsv(folder, 'taxes.csv');
    expect(row[header.indexOf('Base')]).toBe('Dividends');
  });

  it('writes cards.csv and the numbers in accounts.csv', async () => {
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
  });

  it('writes the start balances in accounts.csv, and Remove All Data deletes them', async () => {
    const folder = newFolder();
    const services = newDataTransferServices(folder);
    const wise = unwrap(services.institutions.create({ name: 'Wise', kind: 'bank' }));
    const startBalances = [
      { date: '2023-06-01', amount: 1200, currency: 'EUR' },
      { date: '2023-09-14', amount: -300.5, currency: 'USD' },
    ];
    unwrap(services.accounts.create({ institution_id: wise.id, name: 'Main', start_balances: startBalances }));
    expect(unwrap(await services.dataTransfer.exportAll())).toMatchObject({ rows: { accounts: 2 } });
    expect(readCsv(folder, 'accounts.csv').map((row) => row.slice(-3))).toEqual([
      ['Start Date', 'Start Amount', 'Start Currency'],
      ['2023-06-01', '1200', 'EUR'],
      ['2023-09-14', '-300.5', 'USD'],
    ]);

    unwrap(services.dataTransfer.removeAll());
    const again = unwrap(services.institutions.create({ name: 'Wise', kind: 'bank' }));
    const mayTakeTheIdOfTheRemovedAccount = { institution_id: again.id, name: 'Main' };
    unwrap(services.accounts.create(mayTakeTheIdOfTheRemovedAccount));
    unwrap(await services.dataTransfer.exportAll());
    expect(
      readCsv(folder, 'accounts.csv')
        .slice(1)
        .map((row) => row.slice(-3)),
    ).toEqual([['', '', '']]);
  });
});

describe('DataTransferService: statement formats', () => {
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

  it('Export All writes statement_formats.json', async () => {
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
      rules: 7,
    });
  });

  it('deletes the versions', () => {
    const services = newDataTransferServices(null);
    unwrap(
      services.rules.importFile(
        JSON.stringify([
          {
            name: 'Fees',
            conditions: [{ field: 'amount', operator: 'equals', values: [0] }],
            results: [{ action: 'ignore' }],
          },
        ]),
      ),
    );

    unwrap(services.dataTransfer.removeAll());

    expect(services.versions.list('rules')).toEqual({ versions: [], total_size: 0 });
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
  it('Export All writes date and time as the file wrote them, without utc_datetime and statement_position', async () => {
    const folder = newFolder();
    const source = newDataTransferServices(folder);
    fill(source);
    await source.dataTransfer.exportAll();

    const [header, first] = readCsv(folder, 'transactions.csv');
    expect(header.slice(0, 2)).toEqual(['Date', 'Time']);
    expect(header).not.toContain('Utc Datetime');
    expect(header).not.toContain('Statement Position');
    expect(first.slice(0, 2)).toEqual(['2026-03-10', '19:44:31']);
  });

  it('Export All writes ignored in transactions.csv and no link', async () => {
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

  it('Export All writes rules.json', async () => {
    const folder = newFolder();
    const source = newDataTransferServices(folder);
    fill(source);
    addRule(source);
    expect(unwrap(await source.dataTransfer.exportAll())).toMatchObject({ rules: 8 });
    const file = JSON.parse(readFileSync(path.join(folder, 'rules.json'), 'utf8')) as { name: string; kind?: string }[];
    expect(file.filter((rule) => rule.kind === undefined).map((rule) => rule.name)).toEqual(['Food at Monobank']);
  });

  it('Remove All Data leaves no approvals', () => {
    const services = newDataTransferServices(null);
    fill(services);
    addRule(services);
    const ids = services.transactions.list({}).items.map((row) => row.id);
    expect(unwrap(services.proposals.batchApprove(ids)).approval_id).not.toBeNull();

    unwrap(services.dataTransfer.removeAll());

    expect(services.approvals.ruleChoices()).toEqual([]);
  });

  it('Remove All Data removes the rules', () => {
    const services = newDataTransferServices(null);
    fill(services);
    addRule(services);

    unwrap(services.dataTransfer.removeAll());

    expect(services.rules.list({ kind: ['custom'] }).total).toBe(0);
    expect(services.categories.choices().map((category) => category.name)).toEqual(['Unknown']);
  });

  it('Remove All Data deletes the rules of the user and gives the built-in rules their first enabled, priority, and limits, and no conditions', () => {
    const services = newDataTransferServices(null);
    fill(services);
    addRule(services);
    const [transfer, refund] = services.rules.list({ kind: ['builtin'] }).items;
    const institution = services.institutions.list({}).items[0].id;
    unwrap(
      services.rules.update(transfer.id, {
        enabled: false,
        priority: 5,
        exact_days: 0,
        close_days: 1,
        close_percent: 0,
        conditions: [{ field: 'institution', operator: 'is one of', values: [institution] }],
      }),
    );
    unwrap(services.rules.update(refund.id, { exact_days: 3, close_days: 4 }));

    unwrap(services.dataTransfer.removeAll());

    expect(
      services.rules
        .list({ size: 100 })
        .items.map(({ name, enabled, priority, exact_days, close_days, close_percent, conditions }) => ({
          name,
          enabled,
          priority,
          limits: [exact_days, close_days, close_percent],
          conditions,
        })),
    ).toEqual([
      { name: 'Opposite side of transfer', enabled: true, priority: 80, limits: [2, 10, 3], conditions: [] },
      { name: 'Opposite side of cash transfer', enabled: true, priority: 80, limits: [2, 10, 3], conditions: [] },
      { name: 'Refund of operation', enabled: true, priority: 70, limits: [30, 90, null], conditions: [] },
      { name: 'Commission of transaction', enabled: true, priority: 80, limits: [null, 0, 10], conditions: [] },
      { name: 'Tax withheld of income', enabled: true, priority: 80, limits: [0, 3, null], conditions: [] },
      { name: 'Vacations', enabled: true, priority: 0, limits: [null, null, null], conditions: [] },
      { name: 'Debt repayment', enabled: true, priority: -1, limits: [null, null, 5], conditions: [] },
    ]);
  });
});

describe('A backup of debts', () => {
  const temp = tempFolder();

  it('carries the debts with their records: the copy lists them as the database did', () => {
    const paths = temp.at(path.resolve('electron/db/migrations'));
    runMigrations(paths);
    const db = openDb(paths.dbPath);
    const services = createServices(db, new FakeRatesClient(() => undefined), () => NOW);
    const bank = unwrap(services.institutions.create({ name: 'Northbank', kind: 'bank' }));
    const account = unwrap(services.accounts.create({ institution_id: bank.id, name: 'Current' }));
    unwrap(
      services.transactions.importStatement(
        oneStep([HEADER, row({ bank_description: 'Anna', original_amount: '-500' })]),
        {
          institution_id: bank.id,
          account_id: account.id,
          file_name: 'statement.csv',
        },
      ),
    );
    const [lent] = services.transactions.list({}).items;
    unwrap(services.transactionLinks.create(lent.id, 'debt_records', { kind: 'opening', to_repay: 550 }));
    unwrap(
      services.debts.create({ name: 'Ivan', direction: 'borrowed', currency: 'USD', amount: 90, start: '2026-02-01' }),
    );
    const listed = services.debts.list().items;
    const file = path.join(temp.dir, 'backup.db');

    createBackup(paths.dbPath, file);
    db.close();

    const copy = openDb(file);
    expect(createServices(copy, new FakeRatesClient(() => undefined), () => NOW).debts.list().items).toEqual(listed);
    expect(listed.map((debt) => debt.name)).toEqual(['Anna', 'Ivan']);
    copy.close();
  });
});

describe('DataTransferService: bank connections', () => {
  it('Remove All Data deletes the connections and their secrets', async () => {
    const { services, secrets } = setupBank();
    await connectBank(services);

    unwrap(services.dataTransfer.removeAll());

    expect(services.bankConnections.state().connections).toEqual([]);
    expect(secrets.entries.size).toBe(0);
  });
});
