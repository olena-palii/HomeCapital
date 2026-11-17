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
