import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';
import { test, expect } from './fixtures';

const SEEDED_CATEGORIES =
  fs.readFileSync(path.join(process.cwd(), 'electron/db/seed/categories.csv'), 'utf8').trim().split('\n').length - 1;

test('window.api lists the seeded categories of a new database', async ({ window: page }) => {
  const total = await page.evaluate(async () => (await window.api.categories.list({ size: 1 })).total);
  expect(total).toBe(SEEDED_CATEGORIES);
});

test('window.api reaches the app updates, which do not check in an app run from the sources', async ({
  window: page,
}) => {
  const version = (JSON.parse(fs.readFileSync(path.join(process.cwd(), 'package.json'), 'utf8')) as { version: string })
    .version;

  const state = await page.evaluate(() => window.api.updates.state());

  expect(state).toMatchObject({ version, status: 'not-packaged' });
});

test('the menu of the app on macOS names Home Capital, not the name of the package', async ({ app, window: page }) => {
  test.skip(process.platform !== 'darwin', 'Only macOS has the menu of the app');
  await expect(page.getByRole('main').getByRole('heading', { level: 1 })).toHaveText('Transactions');
  const appMenu = () =>
    app.evaluate(({ Menu }) => {
      const [first] = Menu.getApplicationMenu()?.items ?? [];
      return [first?.label, ...(first?.submenu?.items.map((item) => item.label).filter(Boolean) ?? [])];
    });

  await expect
    .poll(appMenu)
    .toEqual([
      'Home Capital',
      'About Home Capital',
      'Services',
      'Hide Home Capital',
      'Hide Others',
      'Show All',
      'Quit Home Capital',
    ]);
});

test('a second start on the same data folder quits at once, writes nothing, and the first app keeps its window', async ({
  app,
  window: page,
}) => {
  await expect(page.getByRole('main').getByRole('heading', { level: 1 })).toHaveText('Transactions');
  const userData = await app.evaluate(({ app: electronApp }) => electronApp.getPath('userData'));
  const files = () => fs.readdirSync(userData, { recursive: true, encoding: 'utf8' }).sort();
  const before = files();
  const electronBinary = createRequire(import.meta.url)('electron') as string;

  const second = spawnSync(electronBinary, [process.cwd(), `--user-data-dir=${userData}`, '--offline'], {
    encoding: 'utf8',
    env: { ...process.env, E2E_HIDDEN: '1' },
    timeout: 20_000,
  });

  expect(second.status, `signal ${second.signal}, stderr:\n${second.stderr}`).toBe(0);
  expect(files()).toEqual(before);
  await expect(page.getByRole('main').getByRole('heading', { level: 1 })).toHaveText('Transactions');
  expect(await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows().length)).toBe(1);
});

test('the page has no raw ipcRenderer', async ({ window: page }) => {
  expect(await page.evaluate(() => 'ipcRenderer' in window)).toBe(false);
});

test('window.api.onSyncChanged subscribes and returns an unsubscribe function', async ({ window: page }) => {
  expect(await page.evaluate(() => typeof window.api.onSyncChanged(() => {}))).toBe('function');
});

test('the window opens at 1280 x 800, or at the size of the screen work area when that is smaller', async ({
  app,
  window: page,
}) => {
  await expect(page.locator('body')).toBeVisible();
  const { size, workArea } = await app.evaluate(({ BrowserWindow, screen }) => ({
    size: BrowserWindow.getAllWindows()[0].getSize(),
    workArea: screen.getPrimaryDisplay().workAreaSize,
  }));

  expect(size).toEqual([Math.min(1280, workArea.width), Math.min(800, workArea.height)]);
});

test('the window cannot be made smaller than 600 x 400', async ({ app, window: page }) => {
  await expect(page.locator('body')).toBeVisible();
  const minimum = await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].getMinimumSize());

  expect(minimum).toEqual([600, 400]);
});

test('an investment added on the Investments page is listed with its amount and its worked out price', async ({
  window: page,
}) => {
  await page.getByRole('region', { name: 'Investments' }).getByRole('button', { name: 'Investments' }).click();
  await page.getByRole('button', { name: 'Add' }).click();
  const dialog = page.getByRole('dialog', { name: 'Add Investment' });
  await expect(dialog.getByRole('combobox', { name: 'Broker *' })).toHaveText(/IBKR/);

  await dialog.getByRole('combobox', { name: 'Stock Ticker Symbol *' }).fill('VT');
  await dialog.getByRole('textbox', { name: 'Quantity *' }).fill('7.3');
  await dialog.getByRole('textbox', { name: 'Amount *' }).fill('1000');
  await dialog.getByRole('combobox', { name: 'Original Currency *' }).click();
  await page.getByPlaceholder('Search currency...').fill('USD');
  await page.getByRole('option', { name: /USD/ }).click();
  await dialog.getByRole('button', { name: 'Save' }).click();

  await expect(dialog).toBeHidden();
  const stored = await page.evaluate(async () => (await window.api.investments.list({})).items);
  expect(stored).toMatchObject([
    { stock: 'VT', operation: 'buy', quantity: 7.3, original_amount: 1000, price: 136.986301 },
  ]);
  await expect(page.getByRole('table', { name: 'Investments' }).getByText('VT', { exact: true })).toBeVisible();
});

test('a price added on the Stock Prices page is listed with its stock', async ({ window: page }) => {
  await page.getByRole('region', { name: 'Investments' }).getByRole('button', { name: 'Stock Prices' }).click();
  await page.getByRole('button', { name: 'Add' }).click();
  const dialog = page.getByRole('dialog', { name: 'Add Stock Price' });

  await dialog.getByRole('combobox', { name: 'Stock Ticker Symbol *' }).fill('VT');
  await dialog.getByRole('textbox', { name: 'Close *' }).fill('116.3');
  await dialog.getByRole('button', { name: 'Save' }).click();

  await expect(dialog).toBeHidden();
  const stored = await page.evaluate(async () => (await window.api.stockPrices.list({})).items);
  expect(stored).toMatchObject([{ stock: 'VT', close: 116.3, origin: 'manual' }]);
  const table = page.getByRole('table', { name: 'Stock Prices' });
  await expect(table.getByText('VT', { exact: true })).toBeVisible();
  await expect(table.getByText('Entered')).toBeVisible();
});

test('a statement of a sample file is imported by its format through the wizard', async ({ window: page }) => {
  await page.evaluate(async () => {
    const bank = await window.api.institutions.create({ name: 'Northbank', kind: 'bank' });
    if (!bank.ok) throw new Error('No bank');
    const account = await window.api.accounts.create({
      institution_id: bank.data.id,
      name: 'Current',
      currency: 'EUR',
    });
    if (!account.ok) throw new Error('No account');
    const read = { Date: 'date', Description: 'bank_description' };
    const format = await window.api.statementFormats.create({
      name: 'Northbank current',
      institution_id: bank.data.id,
      account: String(account.data.id),
      header: ['Date', 'Description', 'Money out', 'Money in'],
      steps: [
        {
          name: 'Money out',
          filters: [{ column: 'Money out', condition: 'not-one-of', values: [''] }],
          columns: { ...read, 'Money out': 'original_amount' },
          fixed: {},
          sign: 'invert',
        },
        {
          name: 'Money in',
          filters: [{ column: 'Money in', condition: 'not-one-of', values: [''] }],
          columns: { ...read, 'Money in': 'original_amount' },
          fixed: {},
          sign: 'as-is',
        },
      ],
    });
    if (!format.ok) throw new Error(format.issues.map((issue) => issue.message).join('; '));
  });
  await page.getByRole('region', { name: 'Accounts' }).getByRole('button', { name: 'Accounts' }).click();
  await page.getByRole('region', { name: 'Statements' }).getByRole('button', { name: 'Transactions' }).click();
  await page.getByRole('button', { name: 'Import CSV' }).click();
  const wizard = page.getByRole('dialog', { name: 'Import Statement' });
  await wizard
    .getByLabel('CSV file')
    .setInputFiles(path.join(process.cwd(), 'tests/fixtures/statements/money-out-money-in.csv'));
  await expect(wizard.getByRole('combobox', { name: 'Format' })).toHaveText('Northbank current');
  await expect(wizard.getByText('found', { exact: true })).toBeVisible();
  await wizard.getByRole('button', { name: 'Next' }).click();
  await wizard.getByRole('button', { name: 'Next' }).click();
  await expect(wizard.getByRole('textbox', { name: 'Statement From' })).toHaveValue('2026-03-01');
  await wizard.getByRole('button', { name: 'Import' }).click();

  await expect(wizard.getByText('Import Successful!')).toBeVisible();
  await wizard.getByRole('button', { name: 'Close', exact: true }).last().click();
  const table = page.getByRole('table', { name: 'Transactions' });
  await expect(table.getByText('Rent', { exact: true })).toBeVisible();
  await expect(table.getByText('Salary', { exact: true })).toBeVisible();
});

test('a statement of a sample file in Europe/Prague is imported through the wizard, and its night row keeps the day of the file', async ({
  window: page,
}) => {
  await page.evaluate(async () => {
    const bank = await window.api.institutions.create({ name: 'Northbank', kind: 'bank' });
    if (!bank.ok) throw new Error('No bank');
    const account = await window.api.accounts.create({
      institution_id: bank.data.id,
      name: 'Current',
      currency: 'EUR',
    });
    if (!account.ok) throw new Error('No account');
    const format = await window.api.statementFormats.create({
      name: 'Northbank Prague',
      institution_id: bank.data.id,
      account: String(account.data.id),
      header: ['Date', 'Time', 'Description', 'Amount'],
      steps: [
        {
          name: 'Transactions',
          filters: [],
          columns: { Date: 'date', Time: 'time', Description: 'bank_description', Amount: 'original_amount' },
          fixed: {},
          sign: 'as-is',
        },
      ],
      time_zone: 'Europe/Prague',
    });
    if (!format.ok) throw new Error(format.issues.map((issue) => issue.message).join('; '));
  });
  await page.getByRole('region', { name: 'Accounts' }).getByRole('button', { name: 'Accounts' }).click();
  await page.getByRole('region', { name: 'Statements' }).getByRole('button', { name: 'Transactions' }).click();
  await page.getByRole('button', { name: 'Import CSV' }).click();
  const wizard = page.getByRole('dialog', { name: 'Import Statement' });
  await wizard
    .getByLabel('CSV file')
    .setInputFiles(path.join(process.cwd(), 'tests/fixtures/statements/night-row.csv'));
  await expect(wizard.getByRole('combobox', { name: 'Format' })).toHaveText('Northbank Prague');
  await expect(wizard.getByRole('combobox', { name: 'Time zone' })).toHaveText('Europe, Prague');
  await wizard.getByRole('button', { name: 'Next' }).click();
  await wizard.getByRole('button', { name: 'Next' }).click();
  await expect(wizard.getByRole('textbox', { name: 'Statement From' })).toHaveValue('2026-03-01');
  await wizard.getByRole('button', { name: 'Import' }).click();

  await expect(wizard.getByText('Import Successful!')).toBeVisible();
  await wizard.getByRole('button', { name: 'Close', exact: true }).last().click();
  const table = page.getByRole('table', { name: 'Transactions' });
  await expect(table.getByRole('row').filter({ hasText: 'Night taxi' })).toContainText('2026-03-01');
  await expect(table.getByRole('row').filter({ hasText: 'Lunch' })).toContainText('2026-03-01');
  const stored = await page.evaluate(
    async () => (await window.api.transactions.list({ sortBy: 'id', sortOrder: 'asc' })).items,
  );
  expect(stored.map(({ date, time, utc_datetime }) => [date, time, utc_datetime])).toEqual([
    ['2026-03-01', '00:30:00', '2026-02-28T23:30:00Z'],
    ['2026-03-01', '14:00:00', '2026-03-01T13:00:00Z'],
  ]);
});

test('a bank statement whose second step writes to an exchange shows its transfer on Reconciliation, and Approve makes one transfer of both sides', async ({
  window: page,
}) => {
  await page.evaluate(async () => {
    const bank = await window.api.institutions.create({ name: 'Northbank', kind: 'bank' });
    const exchange = await window.api.institutions.create({ name: 'Coinplace', kind: 'exchange' });
    if (!bank.ok || !exchange.ok) throw new Error('No institution');
    const current = await window.api.accounts.create({
      institution_id: bank.data.id,
      name: 'Current',
      currency: 'EUR',
    });
    const spot = await window.api.accounts.create({ institution_id: exchange.data.id, name: 'Main' });
    if (!current.ok || !spot.ok) throw new Error('No account');
    const columns = { Date: 'date', Amount: 'original_amount', Description: 'bank_description' };
    const format = await window.api.statementFormats.create({
      name: 'Northbank current',
      institution_id: bank.data.id,
      account: String(current.data.id),
      header: ['Date', 'Amount', 'Description'],
      steps: [
        { name: 'Transactions', filters: [], columns, fixed: {}, sign: 'as-is' },
        {
          name: 'P2P to exchange',
          filters: [{ column: 'Description', condition: 'contains', text: 'P2P' }],
          columns,
          fixed: { account_id: String(spot.data.id), original_currency: 'EUR' },
          sign: 'invert',
        },
      ],
    });
    if (!format.ok) throw new Error(format.issues.map((issue) => issue.message).join('; '));
  });
  await page.getByRole('region', { name: 'Accounts' }).getByRole('button', { name: 'Accounts' }).click();
  await page.getByRole('region', { name: 'Statements' }).getByRole('button', { name: 'Transactions' }).click();
  await page.getByRole('button', { name: 'Import CSV' }).click();
  const wizard = page.getByRole('dialog', { name: 'Import Statement' });
  await wizard.getByLabel('CSV file').setInputFiles({
    name: 'march.csv',
    mimeType: 'text/csv',
    buffer: Buffer.from('Date,Amount,Description\n2026-03-10,-200,P2P payment\n2026-03-11,-45,Groceries\n'),
  });
  await expect(wizard.getByRole('combobox', { name: 'Format' })).toHaveText('Northbank current');
  await wizard.getByRole('button', { name: 'Next' }).click();
  await expect(wizard.getByRole('table', { name: 'Steps' }).getByText('Coinplace - Main')).toBeVisible();
  await wizard.getByRole('button', { name: 'Next' }).click();
  await wizard.getByRole('button', { name: 'Import' }).click();
  await expect(wizard.getByText('Import Successful!')).toBeVisible();
  await wizard.getByRole('button', { name: 'Close', exact: true }).last().click();

  await page.getByRole('region', { name: 'Statements' }).getByRole('button', { name: 'Reconciliation' }).click();
  await expect(page.getByRole('tab', { name: 'Pending (3)' })).toBeVisible();
  await page.getByRole('table', { name: 'Reconciliation' }).getByText('Transfer to Coinplace Main').click();
  const details = page.getByRole('complementary');
  await expect(details.getByText('Same row of the statement')).toBeVisible();
  await details.getByRole('button', { name: 'Approve' }).click();
  await expect(page.getByRole('tab', { name: 'Pending (1)' })).toBeVisible();

  const transfers = await page.evaluate(async () => (await window.api.transfers.list({ size: 10 })).items);
  expect(transfers).toHaveLength(1);
  expect(transfers[0]).toMatchObject({ sent_amount: 200, received_amount: 200, to_account: 'Coinplace - Main' });
});

test('a transaction of an imported statement is made an expense on Reconciliation and is approved', async ({
  window: page,
}) => {
  await page.evaluate(async () => {
    const bank = await window.api.institutions.create({ name: 'Northbank', kind: 'bank' });
    if (!bank.ok) throw new Error('No bank');
    const account = await window.api.accounts.create({
      institution_id: bank.data.id,
      name: 'Current',
      currency: 'EUR',
    });
    if (!account.ok) throw new Error('No account');
    const imported = await window.api.transactions.importStatement(
      [
        {
          name: 'Transactions',
          rows: [
            ['Date', 'Amount', 'Description'],
            ['2026-03-10', '-45', 'Groceries'],
          ],
          columns: { Date: 'date', Amount: 'original_amount', Description: 'bank_description' },
        },
      ],
      { institution_id: bank.data.id, account_id: account.data.id, file_name: 'march.csv' },
    );
    if (!imported.ok) throw new Error(imported.issues.map((issue) => issue.message).join('; '));
  });
  await page.getByRole('region', { name: 'Statements' }).getByRole('button', { name: 'Reconciliation' }).click();
  await expect(page.getByRole('tab', { name: 'Pending (1)' })).toBeVisible();
  await page.getByRole('table', { name: 'Reconciliation' }).getByText('Groceries').click();

  const details = page.getByRole('complementary', { name: 'Transaction Details' });
  await details.getByRole('button', { name: 'New record' }).click();
  await page.getByRole('menuitem', { name: 'Expense' }).click();
  const dialog = page.getByRole('dialog', { name: 'Add Expense' });
  await expect(dialog.getByRole('textbox', { name: 'Original Amount *' })).toHaveValue('45');
  await dialog.getByRole('combobox', { name: 'Category *' }).click();
  await page.getByRole('option').first().click();
  await dialog.getByRole('button', { name: 'Save' }).click();

  await expect(dialog).toBeHidden();
  await expect(page.getByRole('status').getByText('Transaction approved')).toBeVisible();
  await expect(page.getByRole('tab', { name: 'Approved (1)' })).toBeVisible();
  const stored = await page.evaluate(async () => (await window.api.expenses.list({ transaction: true })).items);
  expect(stored).toMatchObject([{ date: '2026-03-10', original_amount: 45, original_currency: 'EUR' }]);
});

test('a broker file with a trade and its fee, and a rule with the result Investment, give an investment with its commission after Approve', async ({
  window: page,
}) => {
  await page.evaluate(async () => {
    const broker = await window.api.institutions.create({ name: 'Northbroker', kind: 'broker', code: 'NB' });
    if (!broker.ok) throw new Error('No broker');
    const account = await window.api.accounts.create({
      institution_id: broker.data.id,
      name: 'Trading',
      currency: 'USD',
    });
    if (!account.ok) throw new Error('No account');
    const rule = await window.api.rules.create({
      name: 'Trades',
      conditions: [{ field: 'transaction_type', operator: 'is', values: ['Buy'] }],
      results: [{ action: 'create', table: 'investments' }],
      level: 'sure',
    });
    if (!rule.ok) throw new Error(rule.issues.map((issue) => issue.message).join('; '));
    const rows = [
      ['Date', 'Type', 'Amount', 'Fee', 'Ticker', 'Shares', 'Text', 'Fee text'],
      ['2026-03-10', 'Buy', '-1000', '-2', 'ACME', '10', 'ACME order', 'ACME order fee'],
    ];
    const imported = await window.api.transactions.importStatement(
      [
        {
          name: 'Trades',
          rows,
          columns: {
            Date: 'date',
            Type: 'bank_transaction_type',
            Amount: 'original_amount',
            Ticker: 'bank_asset',
            Shares: 'bank_quantity',
            Text: 'bank_description',
          },
        },
        {
          name: 'Fees',
          rows,
          columns: { Date: 'date', Fee: 'original_amount', 'Fee text': 'bank_description' },
        },
      ],
      { institution_id: broker.data.id, account_id: account.data.id, file_name: 'march.csv' },
    );
    if (!imported.ok) throw new Error(imported.issues.map((issue) => issue.message).join('; '));
  });
  await page.getByRole('region', { name: 'Statements' }).getByRole('button', { name: 'Reconciliation' }).click();
  await expect(page.getByRole('tab', { name: 'Pending (2)' })).toBeVisible();
  const pending = page.getByRole('table', { name: 'Reconciliation' });
  await expect(pending.getByText('Investment', { exact: true })).toBeVisible();
  await pending.getByText('Commission of Investment').click();
  await page
    .getByRole('complementary', { name: 'Transaction Details' })
    .getByRole('button', { name: 'Approve' })
    .click();

  await expect(page.getByRole('tab', { name: 'Approved (2)' })).toBeVisible();
  const [investments, commissions] = await page.evaluate(async () => [
    (await window.api.investments.list({ size: 10 })).items,
    (await window.api.commissions.list({ size: 10 })).items,
  ]);
  expect(investments).toMatchObject([{ stock: 'ACME', operation: 'buy', quantity: 10, original_amount: 1000 }]);
  expect(commissions).toMatchObject([{ original_amount: 2, investment_id: investments[0].id }]);
});

test('Approve for a selection, then Undo of its approval, makes the transactions pending and leaves no records', async ({
  window: page,
}) => {
  await page.evaluate(async () => {
    const bank = await window.api.institutions.create({ name: 'Northbank', kind: 'bank' });
    if (!bank.ok) throw new Error('No bank');
    const account = await window.api.accounts.create({
      institution_id: bank.data.id,
      name: 'Current',
      currency: 'EUR',
    });
    if (!account.ok) throw new Error('No account');
    const category = await window.api.categories.create({ name: 'Corner shops' });
    if (!category.ok) throw new Error('No category');
    const rule = await window.api.rules.create({
      name: 'Shops',
      conditions: [{ field: 'description', operator: 'contains', values: ['Shop'] }],
      results: [{ action: 'create', table: 'expenses', category_id: category.data.id }, { action: 'ignore' }],
    });
    if (!rule.ok) throw new Error(rule.issues.map((issue) => issue.message).join('; '));
    const imported = await window.api.transactions.importStatement(
      [
        {
          name: 'Transactions',
          rows: [
            ['Date', 'Amount', 'Description'],
            ['2026-03-10', '-45', 'Shop one'],
            ['2026-03-11', '-30', 'Shop two'],
          ],
          columns: { Date: 'date', Amount: 'original_amount', Description: 'bank_description' },
        },
      ],
      { institution_id: bank.data.id, account_id: account.data.id, file_name: 'march.csv' },
    );
    if (!imported.ok) throw new Error(imported.issues.map((issue) => issue.message).join('; '));
  });
  await page.getByRole('region', { name: 'Statements' }).getByRole('button', { name: 'Reconciliation' }).click();
  await expect(page.getByRole('tab', { name: 'Pending (2)' })).toBeVisible();
  const table = page.getByRole('table', { name: 'Reconciliation' });
  await table.getByRole('checkbox').first().click();
  await page.getByRole('button', { name: 'Approve', exact: true }).click();
  await page.getByRole('menuitem', { name: 'Expense · Corner shops' }).click();
  await expect(page.getByRole('tab', { name: 'Approved (2)' })).toBeVisible();

  await page.getByRole('status').getByRole('button', { name: 'Undo' }).click();
  const dialog = page.getByRole('dialog', { name: 'Undo 2 approvals?' });
  await expect(dialog.getByText('Deletes 2 expenses.')).toBeVisible();
  await dialog.getByRole('button', { name: 'Undo' }).click();

  await expect(page.getByRole('status').getByText('2 approvals undone')).toBeVisible();
  await expect(page.getByRole('tab', { name: 'Pending (2)' })).toBeVisible();
  const left = await page.evaluate(async () => (await window.api.expenses.list({ size: 10 })).total);
  expect(left).toBe(0);
});

test('an import with a rule with auto approval approves its transaction, and Undo Approvals makes it pending again', async ({
  window: page,
}) => {
  await page.evaluate(async () => {
    const bank = await window.api.institutions.create({ name: 'Northbank', kind: 'bank' });
    if (!bank.ok) throw new Error('No bank');
    const account = await window.api.accounts.create({
      institution_id: bank.data.id,
      name: 'Current',
      currency: 'EUR',
    });
    const category = await window.api.categories.create({ name: 'Streaming' });
    if (!account.ok || !category.ok) throw new Error('No account or category');
    const rule = await window.api.rules.create({
      name: 'Streaming',
      conditions: [{ field: 'description', operator: 'contains', values: ['Stream'] }],
      results: [{ action: 'create', table: 'expenses', category_id: category.data.id }],
      level: 'sure',
      auto_approve: true,
    });
    if (!rule.ok) throw new Error(rule.issues.map((issue) => issue.message).join('; '));
    const format = await window.api.statementFormats.create({
      name: 'Northbank current',
      institution_id: bank.data.id,
      account: String(account.data.id),
      header: ['Date', 'Amount', 'Description'],
      steps: [
        {
          name: 'Transactions',
          filters: [],
          columns: { Date: 'date', Amount: 'original_amount', Description: 'bank_description' },
          fixed: {},
          sign: 'as-is',
        },
      ],
    });
    if (!format.ok) throw new Error(format.issues.map((issue) => issue.message).join('; '));
  });
  await page.getByRole('region', { name: 'Accounts' }).getByRole('button', { name: 'Accounts' }).click();
  await page.getByRole('region', { name: 'Statements' }).getByRole('button', { name: 'Transactions' }).click();
  await page.getByRole('button', { name: 'Import CSV' }).click();
  const wizard = page.getByRole('dialog', { name: 'Import Statement' });
  await wizard.getByLabel('CSV file').setInputFiles({
    name: 'march.csv',
    mimeType: 'text/csv',
    buffer: Buffer.from('Date,Amount,Description\n2026-03-10,-12,Stream video\n2026-03-11,-45,Groceries\n'),
  });
  await expect(wizard.getByRole('combobox', { name: 'Format' })).toHaveText('Northbank current');
  await wizard.getByRole('button', { name: 'Next' }).click();
  await wizard.getByRole('button', { name: 'Next' }).click();
  await wizard.getByRole('button', { name: 'Import' }).click();

  await expect(wizard.getByText('1 record approved automatically')).toBeVisible();
  const state = () =>
    page.evaluate(async () => ({
      counts: await window.api.transactions.statusCounts({}),
      expenses: (await window.api.expenses.list({ size: 10 })).total,
    }));
  expect(await state()).toEqual({ counts: { pending: 1, approved: 1, ignored: 0 }, expenses: 1 });

  await wizard.getByRole('button', { name: 'Undo Approvals' }).click();
  const dialog = page.getByRole('dialog', { name: 'Undo 1 approval?' });
  await dialog.getByRole('button', { name: 'Undo' }).click();

  await expect(wizard.getByText('1 approval undone')).toBeVisible();
  expect(await state()).toEqual({ counts: { pending: 2, approved: 0, ignored: 0 }, expenses: 0 });
});

test('Balance Check shows a row of an imported statement, and a written balance added in the details gives its difference', async ({
  window: page,
}) => {
  await page.evaluate(async () => {
    const bank = await window.api.institutions.create({ name: 'Northbank', kind: 'bank' });
    if (!bank.ok) throw new Error('No bank');
    const account = await window.api.accounts.create({
      institution_id: bank.data.id,
      name: 'Current',
      currency: 'EUR',
      start_balances: [{ date: '2026-01-01', amount: 100, currency: 'EUR' }],
    });
    if (!account.ok) throw new Error('No account');
    const imported = await window.api.transactions.importStatement(
      [
        {
          name: 'Transactions',
          rows: [
            ['Date', 'Amount', 'Description'],
            ['2026-03-10', '-45', 'Groceries'],
          ],
          columns: { Date: 'date', Amount: 'original_amount', Description: 'bank_description' },
        },
      ],
      { institution_id: bank.data.id, account_id: account.data.id, file_name: 'march.csv' },
    );
    if (!imported.ok) throw new Error(imported.issues.map((issue) => issue.message).join('; '));
  });
  await page.getByRole('region', { name: 'Statements' }).getByRole('button', { name: 'Balance Check' }).click();
  const row = page.getByRole('table', { name: 'Balance Check' }).getByRole('row').filter({ hasText: 'Current' });
  await expect(row.getByRole('cell', { name: '55.00' })).toBeVisible();
  await row.getByText('Northbank').click();

  const details = page.getByRole('complementary', { name: 'Balance Check Details' });
  await details.getByRole('button', { name: 'Add' }).click();
  const dialog = page.getByRole('dialog', { name: 'Add Written Balance' });
  await dialog.getByRole('textbox', { name: 'Date *' }).fill('2026-03-31');
  await dialog.getByRole('textbox', { name: 'Amount (EUR) *' }).fill('50');
  await dialog.getByRole('button', { name: 'Add' }).click();

  await expect(dialog).toBeHidden();
  await expect(row.getByRole('cell', { name: '+5.00' })).toBeVisible();
  await expect(details.getByText('+5.00 EUR')).toBeVisible();
});

test('a statement without transactions imported through the wizard makes its account Covered in Balance Check', async ({
  window: page,
}) => {
  await page.evaluate(async () => {
    const bank = await window.api.institutions.create({ name: 'Northbank', kind: 'bank' });
    if (!bank.ok) throw new Error('No bank');
    const account = await window.api.accounts.create({
      institution_id: bank.data.id,
      name: 'Current',
      currency: 'EUR',
      start_balances: [{ date: '2025-01-01', amount: 100, currency: 'EUR' }],
    });
    if (!account.ok) throw new Error('No account');
    const columns = { Date: 'date', Amount: 'original_amount', Description: 'bank_description' };
    const imported = await window.api.transactions.importStatement(
      [
        {
          name: 'Transactions',
          rows: [
            ['Date', 'Amount', 'Description'],
            ['2025-03-10', '-45', 'Groceries'],
          ],
          columns,
        },
      ],
      {
        institution_id: bank.data.id,
        account_id: account.data.id,
        file_name: 'first-half.csv',
        period: { from: '2025-01-01', to: '2025-06-30' },
      },
    );
    if (!imported.ok) throw new Error(imported.issues.map((issue) => issue.message).join('; '));
    const format = await window.api.statementFormats.create({
      name: 'Northbank current',
      institution_id: bank.data.id,
      header: Object.keys(columns),
      steps: [{ name: 'All', filters: [], columns, fixed: { account_id: String(account.data.id) }, sign: 'as-is' }],
    });
    if (!format.ok) throw new Error(format.issues.map((issue) => issue.message).join('; '));
  });
  const coverage = () =>
    page.evaluate(async () => {
      const period = { from: '2025-01-01', to: '2025-12-31' };
      const { items } = await window.api.balanceChecks.list({ period });
      return items.map((item) => item.coverage);
    });
  await page.getByRole('region', { name: 'Accounts' }).getByRole('button', { name: 'Accounts' }).click();
  await page.getByRole('region', { name: 'Statements' }).getByRole('button', { name: 'Transactions' }).click();
  expect(await coverage()).toEqual(['partly']);
  await page.getByRole('button', { name: 'Import CSV' }).click();
  const wizard = page.getByRole('dialog', { name: 'Import Statement' });
  await wizard.getByLabel('CSV file').setInputFiles({
    name: 'second-half.csv',
    mimeType: 'text/csv',
    buffer: Buffer.from('Date,Amount,Description\n'),
  });
  await expect(wizard.getByRole('combobox', { name: 'Format' })).toHaveText('Northbank current');
  await wizard.getByRole('button', { name: 'Next' }).click();
  await wizard.getByRole('button', { name: 'Next' }).click();
  await expect(wizard.getByText('The file has no transactions.')).toBeVisible();
  await expect(wizard.getByRole('combobox', { name: 'Account' })).toContainText('Current');
  await wizard.getByRole('textbox', { name: 'Statement From' }).fill('2025-07-01');
  await wizard.getByRole('textbox', { name: 'Statement To' }).fill('2025-12-31');
  await wizard.getByRole('button', { name: 'Import' }).click();

  await expect(wizard.getByText('Import Successful!')).toBeVisible();
  expect(await coverage()).toEqual(['covered']);
});

test.describe('a new install', () => {
  test.use({ welcome: true });

  test('asks once whether to open the demo, and Start with My Data keeps the empty own data', async ({
    window: page,
  }) => {
    const welcome = page.getByRole('dialog', { name: 'Welcome to Home Capital' });
    await expect(welcome).toContainText('Look around with demo data, or start with your own.');

    await welcome.getByRole('button', { name: 'Start with My Data' }).click();
    await expect(welcome).toHaveCount(0);
    await page.reload();

    await expect(page.getByRole('main').getByRole('heading', { level: 1 })).toHaveText('Transactions');
    await expect(welcome).toHaveCount(0);
    expect(await page.evaluate(async () => (await window.api.transactions.list({ size: 1 })).total)).toBe(0);
  });

  test('Open Demo of the welcome question opens the demo with its bar', async ({ window: page }) => {
    test.setTimeout(120_000);
    await page
      .getByRole('dialog', { name: 'Welcome to Home Capital' })
      .getByRole('button', { name: 'Open Demo' })
      .click();

    await expect(page.getByRole('region', { name: 'Demo' })).toBeVisible({ timeout: 90_000 });
    expect(await page.evaluate(async () => (await window.api.transactions.list({ size: 1 })).total)).toBeGreaterThan(
      1000,
    );
  });
});

test('Open Demo, the demo bar, Open My Data, and Remove Demo work in the built app', async ({ app, window: page }) => {
  test.setTimeout(180_000);
  const fileMenu = (label: string) =>
    app.evaluate(({ Menu }, item) => {
      const file = Menu.getApplicationMenu()?.items.find((each) => each.label === 'File');
      const found = file?.submenu?.items.find((each) => each.label === item);
      if (!found) throw new Error(`No menu item ${item}`);
      (found.click as () => void)();
    }, label);
  const demoFile = path.join(await app.evaluate(({ app: electronApp }) => electronApp.getPath('userData')), 'demo.db');
  const bar = page.getByRole('region', { name: 'Demo' });
  const transactions = () => page.evaluate(async () => (await window.api.transactions.list({ size: 1 })).total);
  await expect(page.getByRole('main').getByRole('heading', { level: 1 })).toHaveText('Transactions');
  await expect(bar).toHaveCount(0);

  await page.evaluate(() => {
    new MutationObserver(() => {
      if (document.querySelector('[role="status"][aria-label="Generating the demo..."]'))
        sessionStorage.setItem('demo-generating-shown', 'yes');
    }).observe(document.body, { childList: true, subtree: true });
  });
  await fileMenu('Open Demo');
  await expect
    .poll(() => page.evaluate(() => sessionStorage.getItem('demo-generating-shown')), { timeout: 120_000 })
    .toBe('yes');
  await expect(bar).toBeVisible({ timeout: 120_000 });
  await expect(page.getByRole('status', { name: 'Generating the demo...' })).toHaveCount(0);
  await expect(bar).toContainText('You are looking at demo data. Your own data is not changed.');
  expect(await transactions()).toBeGreaterThan(1000);
  expect(fs.existsSync(demoFile)).toBe(true);

  await bar.getByRole('button', { name: 'Open My Data' }).click();
  await expect(bar).toHaveCount(0);
  await expect(page.getByRole('main').getByRole('heading', { level: 1 })).toHaveText('Transactions');
  expect(await transactions()).toBe(0);
  expect(fs.existsSync(demoFile)).toBe(true);

  await fileMenu('Open Demo');
  await expect(bar).toBeVisible({ timeout: 60_000 });
  await bar.getByRole('button', { name: 'Remove Demo' }).click();
  await page.getByRole('dialog', { name: 'Remove the demo?' }).getByRole('button', { name: 'Remove Demo' }).click();
  await expect(bar).toHaveCount(0);
  await expect(page.getByRole('main').getByRole('heading', { level: 1 })).toHaveText('Transactions');
  expect(await transactions()).toBe(0);
  expect(fs.existsSync(demoFile)).toBe(false);
});

test('Claude Desktop runs the proxy of the config with the app binary, lists the tools, and reaches the open app', async ({
  window: page,
}) => {
  const state = (await page.evaluate(() => window.api.mcp.state())) as { config: string };
  const { mcpServers } = JSON.parse(state.config) as {
    mcpServers: Record<string, { command: string; args: string[]; env: Record<string, string> }>;
  };
  const server = mcpServers['Home Capital'];
  const client = new Client({ name: 'e2e', version: '1.0.0' });
  await client.connect(new StdioClientTransport({ command: server.command, args: server.args, env: server.env }));
  try {
    const { tools } = await client.listTools();
    const status = await client.callTool({ name: 'get_status', arguments: {} });

    expect(tools.map((tool) => tool.name)).toContain('preview_statement_import');
    expect(status.isError).toBeFalsy();
    expect(JSON.parse((status.content as { text: string }[])[0].text)).toMatchObject({
      open: true,
      database: 'own data',
    });
  } finally {
    await client.close();
  }
});
