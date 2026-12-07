import { test as base, _electron as electron } from '@playwright/test';
import type { ElectronApplication, Page } from '@playwright/test';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

type Fixtures = {
  allowNetwork: boolean;
  app: ElectronApplication;
  window: Page;
};

/* eslint-disable react-hooks/rules-of-hooks -- `use` here is Playwright's fixture callback, not React's use() hook */
export const test = base.extend<Fixtures>({
  // Offline by default so E2E tests never hit external rate APIs; override with `test.use({ allowNetwork: true })`.
  allowNetwork: [false, { option: true }],
  app: async ({ allowNetwork, headless }, use) => {
    // The project folder, as `electron .` runs it, so the app finds its migrations and seeds; a fresh data folder per test.
    const userData = fs.mkdtempSync(path.join(os.tmpdir(), 'gc-e2e-'));
    const args = [process.cwd(), `--user-data-dir=${userData}`, ...(allowNetwork ? [] : ['--offline'])];
    // The window stays hidden so a run does not take over the screen; Playwright's `--headed` shows it.
    const env = { ...process.env, E2E_HIDDEN: headless ? '1' : '0' } as Record<string, string>;
    const app = await electron.launch({ args, env });
    await use(app);
    await app.close();
    fs.rmSync(userData, { recursive: true, force: true });
  },
  window: async ({ app }, use) => {
    const page = await app.firstWindow();
    await page.waitForLoadState('domcontentloaded');
    await use(page);
  },
});
/* eslint-enable react-hooks/rules-of-hooks */

export { expect } from '@playwright/test';
