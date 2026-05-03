import { test, expect } from './fixtures'

test.skip('app loads and shows heading', async ({ window }) => {
  await expect(window.getByRole('heading', { level: 1 })).toHaveText('Grand Capital')
})
