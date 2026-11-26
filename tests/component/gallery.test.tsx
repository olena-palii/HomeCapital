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
