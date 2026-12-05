import fs from 'node:fs';
import path from 'node:path';
import { test, expect } from './fixtures';

/** Number of categories in the first-launch seed file. */
const SEEDED_CATEGORIES =
  fs.readFileSync(path.join(process.cwd(), 'electron/db/seed/categories.csv'), 'utf8').trim().split('\n').length - 1;

test('window.api lists the seeded categories of a new database', async ({ window: page }) => {
  const total = await page.evaluate(async () => (await window.api.categories.list({ size: 1 })).total);
  expect(total).toBe(SEEDED_CATEGORIES);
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

test('an investment added on the Investments page is listed with its computed proceeds', async ({ window: page }) => {
  // A new database has the broker IBKR, which Add opens with.
  await page.getByRole('region', { name: 'Investments' }).getByRole('button', { name: 'Investments' }).click();
  await page.getByRole('button', { name: 'Add' }).click();
  const dialog = page.getByRole('dialog', { name: 'Add Investment' });
  await expect(dialog.getByRole('combobox', { name: 'Broker *' })).toHaveText(/IBKR/);

  await dialog.getByRole('combobox', { name: 'Stock Ticker Symbol *' }).fill('VT');
  await dialog.getByRole('textbox', { name: 'Quantity *' }).fill('12');
  await dialog.getByRole('textbox', { name: 'Price *' }).fill('142.62');
  await dialog.getByRole('combobox', { name: 'Original Currency *' }).click();
  await page.getByPlaceholder('Search currency...').fill('USD');
  await page.getByRole('option', { name: /USD/ }).click();
  await dialog.getByRole('button', { name: 'Save' }).click();

  await expect(dialog).toBeHidden();
  const stored = await page.evaluate(async () => (await window.api.investments.list({})).items);
  expect(stored).toMatchObject([
    { stock: 'VT', operation: 'buy', quantity: 12, price: 142.62, original_amount: 1711.44 },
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

test('a statement imported through the wizard lists its transactions on the Transactions page', async ({
  window: page,
}) => {
  // The card the statement is of: Black of the bank Monobank.
  await page.evaluate(async () => {
    const bank = await window.api.institutions.create({ name: 'Monobank', kind: 'bank' });
    if (!bank.ok) throw new Error('No bank');
    await window.api.accounts.create({ institution_id: bank.data.id, name: 'Black', currency: 'EUR', type: 'card' });
  });
  // The app opens on Transactions before the card exists: open it again from another page, as after adding a card.
  await page.getByRole('region', { name: 'Accounts' }).getByRole('button', { name: 'Accounts' }).click();
  await page.getByRole('region', { name: 'Statements' }).getByRole('button', { name: 'Transactions' }).click();
  await page.getByRole('button', { name: 'Import CSV' }).click();
  const wizard = page.getByRole('dialog', { name: 'Import from CSV' });
  await wizard.getByLabel('CSV file').setInputFiles({
    name: 'march.csv',
    mimeType: 'text/csv',
    buffer: Buffer.from('Date,Amount,Description\n2026-03-01,-4.50,Coffee shop\n2026-03-04,1200,Salary March\n'),
  });
  /** Sets a value by hand for a field of Map: picks the option of its control. */
  const setValue = async (field: string, option: RegExp | string) => {
    await wizard.getByRole('combobox', { name: `Column for ${field}`, exact: true }).click();
    await page.getByRole('option', { name: 'Set a value' }).click();
    await wizard
      .getByRole('group', { name: `Value for ${field}` })
      .getByRole('combobox', { name: field })
      .click();
    await page.getByRole('option', { name: option }).click();
  };
  await setValue('Institution', 'Monobank');
  await setValue('Account', /Black/);
  await wizard.getByRole('button', { name: 'Next' }).click();
  await wizard.getByRole('button', { name: 'Next' }).click();
  await expect(wizard.getByRole('textbox', { name: 'Statement From' })).toHaveValue('2026-03-01');
  await wizard.getByRole('button', { name: 'Import' }).click();

  await expect(wizard.getByText('Import Successful!')).toBeVisible();
  await wizard.getByRole('button', { name: 'Close', exact: true }).last().click();
  // The page shows the year of the header: the transactions are of 2026.
  const table = page.getByRole('table', { name: 'Transactions' });
  await expect(table.getByText('Coffee shop')).toBeVisible();
  await expect(table.getByText('Salary March')).toBeVisible();
});
