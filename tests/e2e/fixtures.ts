import { test as base, _electron as electron } from '@playwright/test'
import type { ElectronApplication, Page } from '@playwright/test'
import path from 'node:path'

type Fixtures = {
  app: ElectronApplication
  window: Page
}

/* eslint-disable react-hooks/rules-of-hooks -- `use` here is Playwright's fixture callback, not React's use() hook */
export const test = base.extend<Fixtures>({
  // eslint-disable-next-line no-empty-pattern
  app: async ({ }, use) => {
    const app = await electron.launch({
      args: [path.join(process.cwd(), 'dist-electron/main.js')],
    })
    await use(app)
    await app.close()
  },
  window: async ({ app }, use) => {
    const page = await app.firstWindow()
    await page.waitForLoadState('domcontentloaded')
    await use(page)
  },
})
/* eslint-enable react-hooks/rules-of-hooks */

export { expect } from '@playwright/test'
