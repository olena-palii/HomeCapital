import { describe, expect, it } from 'vitest';
import { PRODUCT_NAME, appMenuOf } from '../../../electron/app-menu';

describe('appMenuOf', () => {
  it('names the app by its product name in the menu of macOS, not by the name of the package', () => {
    const menu = appMenuOf(PRODUCT_NAME);
    const items = (menu.submenu as { role?: string; label?: string; type?: string }[]).filter(
      (item) => item.type !== 'separator',
    );

    expect(PRODUCT_NAME).toBe('Home Capital');
    expect(menu.label).toBe('Home Capital');
    expect(items.map(({ role, label }) => [role, label])).toEqual([
      ['about', 'About Home Capital'],
      ['services', undefined],
      ['hide', 'Hide Home Capital'],
      ['hideOthers', undefined],
      ['unhide', undefined],
      ['quit', 'Quit Home Capital'],
    ]);
  });
});
