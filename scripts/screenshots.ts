// `npm run screenshots`: the screenshots of the docs, made of the demo. The built app (`npm run build` first) starts
// hidden in a temporary folder with the demo open, which it generates, and with `--screenshots`, which hides the demo
// bar; each page is opened from the menu and saved as a PNG file in docs/screenshots/. Then the same demo opens again
// without the switch, for the picture of the demo bar. Never the data of the user.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { _electron as electron } from '@playwright/test';
import type { ElectronApplication, Page } from '@playwright/test';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT = path.join(ROOT, 'docs/screenshots');

/** A page of the app as the menu opens it, the size of the window, and the file it is saved to. */
type Shot = {
  file: string;
  tab: 'Data' | 'Reports';
  section: string;
  item: string;
  size?: [number, number];
  /** A row of the table to open, by a text it shows: the picture has its details panel, once its button shows. */
  details?: { row: string; panel: string; button?: string };
  /** The menu on the left shows: only the pictures of the README have it, those of the docs show the page alone. */
  menu?: boolean;
};

/** The window of the app as it opens (user-interface.md 3.1). */
const WINDOW: [number, number] = [1280, 800];
/** The wide picture at the top of the README. */
const WIDE: [number, number] = [1600, 960];

const SHOTS: Shot[] = [
  // The README: the window as the app opens, with its menu.
  { file: 'readme-capital-report.png', tab: 'Reports', section: 'Reports', item: 'Capital', size: WIDE, menu: true },
  {
    file: 'readme-reconciliation.png',
    tab: 'Data',
    section: 'Statements',
    item: 'Reconciliation',
    size: WIDE,
    menu: true,
    details: { row: 'Cafe Demo', panel: 'Transaction Details', button: 'Approve' },
  },
  { file: 'readme-expenses-report.png', tab: 'Reports', section: 'Reports', item: 'Expenses', menu: true },
  // The docs: the page alone.
  { file: 'capital-report.png', tab: 'Reports', section: 'Reports', item: 'Capital' },
  { file: 'cash-flow-report.png', tab: 'Reports', section: 'Reports', item: 'Cash Flow' },
  { file: 'expenses-report.png', tab: 'Reports', section: 'Reports', item: 'Expenses' },
  { file: 'incomes-report.png', tab: 'Reports', section: 'Reports', item: 'Incomes' },
  { file: 'taxes-fees-report.png', tab: 'Reports', section: 'Reports', item: 'Taxes & Fees' },
  { file: 'investments-report.png', tab: 'Reports', section: 'Reports', item: 'Investments' },
  { file: 'debts-report.png', tab: 'Reports', section: 'Reports', item: 'Debts' },
  { file: 'year-comparison.png', tab: 'Reports', section: 'Comparison', item: 'Year Comparison' },
  { file: 'transactions.png', tab: 'Data', section: 'Statements', item: 'Transactions' },
  // A pending transaction with its proposal, the reason of the rule, and Approve.
  {
    file: 'reconciliation.png',
    tab: 'Data',
    section: 'Statements',
    item: 'Reconciliation',
    size: WIDE,
    details: { row: 'Cafe Demo', panel: 'Transaction Details', button: 'Approve' },
  },
  // An account with its coverage by statements and the balances its bank wrote.
  {
    file: 'balance-check.png',
    tab: 'Data',
    section: 'Statements',
    item: 'Balance Check',
    size: WIDE,
    details: { row: 'Demo Bank CZ', panel: 'Balance Check Details' },
  },
  { file: 'classification-rules.png', tab: 'Data', section: 'Statements', item: 'Classification Rules' },
  { file: 'statements.png', tab: 'Data', section: 'Statements', item: 'Statements' },
  { file: 'statement-formats.png', tab: 'Data', section: 'Statements', item: 'Statement Formats' },
  { file: 'expenses.png', tab: 'Data', section: 'Expenses', item: 'Expenses' },
  { file: 'incomes.png', tab: 'Data', section: 'Earnings', item: 'Incomes' },
  { file: 'transfers.png', tab: 'Data', section: 'Accounts', item: 'Transfers' },
  { file: 'accounts.png', tab: 'Data', section: 'Accounts', item: 'Accounts' },
  { file: 'debts.png', tab: 'Data', section: 'Accounts', item: 'Debts' },
  { file: 'investments.png', tab: 'Data', section: 'Investments', item: 'Investments' },
  { file: 'stock-prices.png', tab: 'Data', section: 'Investments', item: 'Stock Prices' },
  { file: 'rates.png', tab: 'Data', section: 'Rates', item: 'Rates' },
];

/** The picture of the demo bar, on the Cash Flow Report. */
const BAR = 'demo-bar.png';

/** How long the page is given to take the width of the menu it hid. */
const MENU_MS = 800;

/** How long a page is given after its title shows: its data loads, and its charts finish drawing. */
const SETTLE_MS = 2500;

/**
 * Starts the built app hidden on the demo of a new temporary folder.
 * @param folder - the folder of its data.
 * @param bar - whether the demo bar shows: without it, the switch `--screenshots` hides it.
 */
async function launch(folder: string, bar: boolean): Promise<{ app: ElectronApplication; page: Page }> {
  fs.writeFileSync(path.join(folder, 'settings.json'), `${JSON.stringify({ demo: { open: true } }, null, 2)}\n`);
  const app = await electron.launch({
    args: [ROOT, `--user-data-dir=${folder}`, '--offline', ...(bar ? [] : ['--screenshots'])],
    env: { ...process.env, E2E_HIDDEN: '1' },
    timeout: 180_000,
  });
  const page = await app.firstWindow({ timeout: 180_000 });
  await page.waitForLoadState('domcontentloaded');
  await page.getByRole('main').getByRole('heading', { level: 1 }).waitFor({ timeout: 180_000 });
  return { app, page };
}

/** Sets the size of the window and of the page in it. */
async function resize(app: ElectronApplication, page: Page, [width, height]: [number, number]): Promise<void> {
  await app.evaluate(
    ({ BrowserWindow }, size) => BrowserWindow.getAllWindows()[0].setContentSize(size[0], size[1]),
    [width, height],
  );
  await page.setViewportSize({ width, height });
}

/** Opens a page from the menu and waits for it to settle. */
async function open(page: Page, shot: Pick<Shot, 'tab' | 'section' | 'item'>): Promise<void> {
  await page.getByRole('tab', { name: shot.tab }).click();
  await page.getByRole('region', { name: shot.section }).getByRole('button', { name: shot.item, exact: true }).click();
  await page.getByRole('main').getByRole('heading', { level: 1 }).waitFor();
  await page.waitForTimeout(SETTLE_MS);
  await page.mouse.move(0, 0);
}

/** Saves the window, with the menu on the left or without it; the menu is shown again after. */
async function shoot(page: Page, file: string, menu: boolean): Promise<void> {
  if (menu) return void (await page.screenshot({ path: file }));
  await page.getByRole('button', { name: 'Hide menu' }).click();
  await page.waitForTimeout(MENU_MS);
  await page.mouse.move(0, 0);
  await page.screenshot({ path: file });
  await page.getByRole('button', { name: 'Show menu' }).click();
}

async function main(): Promise<void> {
  fs.mkdirSync(OUT, { recursive: true });
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'gc-screenshots-'));
  try {
    const { app, page } = await launch(folder, false);
    try {
      for (const shot of SHOTS) {
        await resize(app, page, shot.size ?? WINDOW);
        await open(page, shot);
        if (shot.details) {
          const { row, panel, button } = shot.details;
          await page.getByRole('main').getByRole('table').getByRole('row').filter({ hasText: row }).first().click();
          const details = page.getByRole('complementary', { name: panel });
          await (button ? details.getByRole('button', { name: button }) : details).waitFor();
          await page.waitForTimeout(SETTLE_MS);
          await page.mouse.move(0, 0);
        }
        await shoot(page, path.join(OUT, shot.file), shot.menu ?? false);
        console.log(`docs/screenshots/${shot.file}`);
      }
    } finally {
      await app.close();
    }
    // The same demo, opened again with its bar.
    const { app: withBar, page: barPage } = await launch(folder, true);
    try {
      await resize(withBar, barPage, WINDOW);
      await open(barPage, { tab: 'Reports', section: 'Reports', item: 'Cash Flow' });
      await barPage.getByRole('region', { name: 'Demo' }).waitFor();
      await shoot(barPage, path.join(OUT, BAR), false);
      console.log(`docs/screenshots/${BAR}`);
    } finally {
      await withBar.close();
    }
  } finally {
    fs.rmSync(folder, { recursive: true, force: true });
  }
}

main().catch((err: unknown) => {
  console.error(err);
  process.exit(1);
});
