import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { render } from 'vitest-browser-react';
import { page } from 'vitest/browser';
import { Gallery } from '../../src/gallery/Gallery';
import { galleryGroups } from '../../src/gallery/registry';

// The gallery is a tool for reviewing the look, not a part of the app, and what its pages show is tested with the
// components. Here every page only has to open: `setup.ts` fails the test when a component on it writes to the
// console.
beforeEach(async () => {
  await page.viewport(1280, 800);
});

afterEach(async () => {
  await page.viewport(414, 896);
});

describe('component gallery', () => {
  it.each(galleryGroups.flatMap((group) => group.items.map((item) => [group.title, item.label, item.id] as const)))(
    '%s → %s opens without errors',
    async (_group, label, id) => {
      const screen = await render(<Gallery initialPage={id} />);

      await expect.element(screen.getByRole('heading', { level: 1 }).first()).toHaveTextContent(label);
    },
  );
});

describe('import wizard page of the gallery', () => {
  it('shows the wizard with a question, with the dates of Confirm, and with more lines of the result', async () => {
    const screen = await render(<Gallery initialPage="dialogs/import" />);

    await expect.element(screen.getByText('Confirm: with a question of the import')).toBeVisible();
    await expect.element(screen.getByText('3 account numbers match no account of Monobank')).toBeVisible();
    await expect.element(screen.getByText('Confirm: with the dates of a statement')).toBeVisible();
    await expect.element(screen.getByRole('textbox', { name: 'Statement From' })).toHaveValue('2026-03-01');
    await expect.element(screen.getByRole('textbox', { name: 'Statement To' })).toHaveValue('2026-03-09');
    await expect.element(screen.getByText('2 records updated')).toBeVisible();
    await expect.element(screen.getByText('1 record changed')).toBeVisible();
    await expect.element(screen.getByText('0 accounts created')).not.toBeInTheDocument();
  });
});
