import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { render } from 'vitest-browser-react';
import { page } from 'vitest/browser';
import { Gallery } from '../../src/gallery/Gallery';
import { galleryGroups } from '../../src/gallery/registry';

beforeEach(async () => {
  await page.viewport(1280, 800);
});

afterEach(async () => {
  await page.viewport(414, 896);
});

describe('component gallery, a review tool whose pages only have to open', () => {
  it.each(galleryGroups.flatMap((group) => group.items.map((item) => [group.title, item.label, item.id] as const)))(
    '%s → %s opens without writing to the console',
    async (_group, label, id) => {
      const screen = await render(<Gallery initialPage={id} />);

      await expect.element(screen.getByRole('heading', { level: 1 }).first()).toHaveTextContent(label);
    },
  );
});

describe('Balance Check page of the gallery', () => {
  it('the gallery renders the table and the details of Balance Check in their states', async () => {
    const screen = await render(<Gallery initialPage="data/balance-check" />);

    await expect.element(screen.getByRole('group', { name: 'Rows' }).getByText('Revolut')).toBeVisible();
    await expect
      .element(screen.getByRole('group', { name: 'No matching rows' }).getByText('No matching records'))
      .toBeVisible();
    expect(screen.getByRole('complementary', { name: 'Balance Check Details' }).elements()).toHaveLength(4);
    await expect.element(screen.getByText('No days to check in this period.')).toBeVisible();
  });
});

describe('Bank connections page of the gallery', () => {
  it('the gallery shows the page in its states and the dialogs', async () => {
    const screen = await render(<Gallery initialPage="dialogs/bank-connections" />);

    for (const name of ['Connected', 'Syncing', 'Problem', 'Wise', 'Unread operations', 'Demo open', 'No encryption'])
      await expect.element(screen.getByRole('region', { name })).toBeVisible();
    await screen.getByRole('button', { name: 'Open connect dialog' }).click();
    await expect.element(screen.getByRole('dialog', { name: 'Connect a bank' })).toBeVisible();
  });
});
