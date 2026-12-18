import type { MenuItemConstructorOptions } from 'electron';

/**
 * The name of the app as the user reads it: the menu of macOS, the About panel, the log. `app.name` is the `name` of
 * `package.json`, `home-capital`, which also names the folder of the data, so it is never changed; the `productName`
 * of electron-builder names the app bundle, the Dock, and the installers alike.
 */
export const PRODUCT_NAME = 'Home Capital';

/**
 * The menu of the app on macOS, as the role `appMenu` builds it, with the product name in place of `app.name`.
 * @param name - the product name.
 * @returns About, Services, Hide, Hide Others, Show All, and Quit, each doing what its role does.
 */
export function appMenuOf(name: string): MenuItemConstructorOptions {
  return {
    label: name,
    submenu: [
      { role: 'about', label: `About ${name}` },
      { type: 'separator' },
      { role: 'services' },
      { type: 'separator' },
      { role: 'hide', label: `Hide ${name}` },
      { role: 'hideOthers' },
      { role: 'unhide' },
      { type: 'separator' },
      { role: 'quit', label: `Quit ${name}` },
    ],
  };
}
