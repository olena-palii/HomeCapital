import { test as base, _electron as electron } from '@playwright/test';
import type { ElectronApplication, Page } from '@playwright/test';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

type Fixtures = {
  app: ElectronApplication;
  window: Page;
};

/* eslint-disable react-hooks/rules-of-hooks -- `use` here is Playwright's fixture callback, not React's use() hook */
export const test = base.extend<Fixtures>({
  // eslint-disable-next-line no-empty-pattern
  app: async ({}, use) => {
    // The project folder, as `electron .` runs it, so the app finds its migrations and seeds; a fresh data folder per test.
    const userData = fs.mkdtempSync(path.join(os.tmpdir(), 'gc-e2e-'));
    const app = await electron.launch({
      args: [process.cwd(), `--user-data-dir=${userData}`],
    });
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
