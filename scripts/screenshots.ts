import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { _electron as electron } from '@playwright/test';
import type { ElectronApplication, Page } from '@playwright/test';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT = path.join(ROOT, 'docs/screenshots');

type Menu = 'shown' | 'hidden';

type Shot = {
  file: string;
  tab: 'Data' | 'Reports';
  section: string;
  item: string;
  size?: [number, number];
  details?: { rowText: string; panel: string; waitForButton?: string };
  menu?: Menu;
};

const APP_WINDOW_AS_IT_OPENS: [number, number] = [1280, 800];
const WIDE: [number, number] = [1600, 960];

const README_SHOTS_WITH_MENU: Shot[] = [
  { file: 'readme-capital-report.png', tab: 'Reports', section: 'Reports', item: 'Capital', size: WIDE, menu: 'shown' },
  {
    file: 'readme-reconciliation.png',
    tab: 'Data',
    section: 'Statements',
    item: 'Reconciliation',
    size: WIDE,
    menu: 'shown',
    details: { rowText: 'Cafe Demo', panel: 'Transaction Details', waitForButton: 'Approve' },
  },
  { file: 'readme-expenses-report.png', tab: 'Reports', section: 'Reports', item: 'Expenses', menu: 'shown' },
];

const DOCS_SHOTS_OF_THE_PAGE_ALONE: Shot[] = [
  { file: 'capital-report.png', tab: 'Reports', section: 'Reports', item: 'Capital' },
  { file: 'cash-flow-report.png', tab: 'Reports', section: 'Reports', item: 'Cash Flow' },
  { file: 'expenses-report.png', tab: 'Reports', section: 'Reports', item: 'Expenses' },
  { file: 'incomes-report.png', tab: 'Reports', section: 'Reports', item: 'Incomes' },
  { file: 'taxes-fees-report.png', tab: 'Reports', section: 'Reports', item: 'Taxes & Fees' },
  { file: 'investments-report.png', tab: 'Reports', section: 'Reports', item: 'Investments' },
  { file: 'debts-report.png', tab: 'Reports', section: 'Reports', item: 'Debts' },
  { file: 'year-comparison.png', tab: 'Reports', section: 'Comparison', item: 'Year Comparison' },
  { file: 'transactions.png', tab: 'Data', section: 'Statements', item: 'Transactions' },
  {
    file: 'reconciliation.png',
    tab: 'Data',
    section: 'Statements',
    item: 'Reconciliation',
    size: WIDE,
    details: { rowText: 'Cafe Demo', panel: 'Transaction Details', waitForButton: 'Approve' },
  },
  {
    file: 'balance-check.png',
    tab: 'Data',
    section: 'Statements',
    item: 'Balance Check',
    size: WIDE,
    details: { rowText: 'Demo Bank CZ', panel: 'Balance Check Details' },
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

const SHOTS = [...README_SHOTS_WITH_MENU, ...DOCS_SHOTS_OF_THE_PAGE_ALONE];

const DEMO_BAR_ON_CASH_FLOW_REPORT = 'demo-bar.png';

const MS_FOR_PAGE_TO_TAKE_WIDTH_OF_HIDDEN_MENU = 800;

const MS_FOR_DATA_TO_LOAD_AND_CHARTS_TO_DRAW = 2500;

const HIDES_THE_DEMO_BAR = '--screenshots';

async function launchHiddenOnDemo(
  dataFolder: string,
  { demoBar }: { demoBar: boolean },
): Promise<{ app: ElectronApplication; page: Page }> {
  fs.writeFileSync(path.join(dataFolder, 'settings.json'), `${JSON.stringify({ demo: { open: true } }, null, 2)}\n`);
  const app = await electron.launch({
    args: [ROOT, `--user-data-dir=${dataFolder}`, '--offline', ...(demoBar ? [] : [HIDES_THE_DEMO_BAR])],
    env: { ...process.env, E2E_HIDDEN: '1' },
    timeout: 180_000,
  });
  const page = await app.firstWindow({ timeout: 180_000 });
  await page.waitForLoadState('domcontentloaded');
  await page.getByRole('main').getByRole('heading', { level: 1 }).waitFor({ timeout: 180_000 });
  return { app, page };
}

async function resize(app: ElectronApplication, page: Page, [width, height]: [number, number]): Promise<void> {
  await app.evaluate(
    ({ BrowserWindow }, size) => BrowserWindow.getAllWindows()[0].setContentSize(size[0], size[1]),
    [width, height],
  );
  await page.setViewportSize({ width, height });
}

async function openFromMenuAndSettle(page: Page, shot: Pick<Shot, 'tab' | 'section' | 'item'>): Promise<void> {
  await page.getByRole('tab', { name: shot.tab }).click();
  await page.getByRole('region', { name: shot.section }).getByRole('button', { name: shot.item, exact: true }).click();
  await page.getByRole('main').getByRole('heading', { level: 1 }).waitFor();
  await page.waitForTimeout(MS_FOR_DATA_TO_LOAD_AND_CHARTS_TO_DRAW);
  await page.mouse.move(0, 0);
}

async function shootThenShowMenu(page: Page, file: string, menu: Menu): Promise<void> {
  if (menu === 'shown') return void (await page.screenshot({ path: file }));
  await page.getByRole('button', { name: 'Hide menu' }).click();
  await page.waitForTimeout(MS_FOR_PAGE_TO_TAKE_WIDTH_OF_HIDDEN_MENU);
  await page.mouse.move(0, 0);
  await page.screenshot({ path: file });
  await page.getByRole('button', { name: 'Show menu' }).click();
}

async function main(): Promise<void> {
  fs.mkdirSync(OUT, { recursive: true });
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'gc-screenshots-'));
  try {
    const { app, page } = await launchHiddenOnDemo(folder, { demoBar: false });
    try {
      for (const shot of SHOTS) {
        await resize(app, page, shot.size ?? APP_WINDOW_AS_IT_OPENS);
        await openFromMenuAndSettle(page, shot);
        if (shot.details) {
          const { rowText, panel, waitForButton } = shot.details;
          await page.getByRole('main').getByRole('table').getByRole('row').filter({ hasText: rowText }).first().click();
          const details = page.getByRole('complementary', { name: panel });
          await (waitForButton ? details.getByRole('button', { name: waitForButton }) : details).waitFor();
          await page.waitForTimeout(MS_FOR_DATA_TO_LOAD_AND_CHARTS_TO_DRAW);
          await page.mouse.move(0, 0);
        }
        await shootThenShowMenu(page, path.join(OUT, shot.file), shot.menu ?? 'hidden');
        console.log(`docs/screenshots/${shot.file}`);
      }
    } finally {
      await app.close();
    }
    const { app: withBar, page: barPage } = await launchHiddenOnDemo(folder, { demoBar: true });
    try {
      await resize(withBar, barPage, APP_WINDOW_AS_IT_OPENS);
      await openFromMenuAndSettle(barPage, { tab: 'Reports', section: 'Reports', item: 'Cash Flow' });
      await barPage.getByRole('region', { name: 'Demo' }).waitFor();
      await shootThenShowMenu(barPage, path.join(OUT, DEMO_BAR_ON_CASH_FLOW_REPORT), 'hidden');
      console.log(`docs/screenshots/${DEMO_BAR_ON_CASH_FLOW_REPORT}`);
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
