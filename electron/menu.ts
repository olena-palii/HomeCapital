import { Menu, shell } from 'electron';
import type { MenuItemConstructorOptions } from 'electron';

/**
 * Sets the native app menu: the standard sections plus Help -> Open Logs Folder.
 * @param logsPath - folder the log files are written to.
 */
export function setAppMenu(logsPath: string): void {
  const template: MenuItemConstructorOptions[] = [
    ...(process.platform === 'darwin' ? [{ role: 'appMenu' as const }] : []),
    { role: 'editMenu' },
    { role: 'viewMenu' },
    { role: 'windowMenu' },
    {
      role: 'help',
      submenu: [{ label: 'Open Logs Folder', click: () => void shell.openPath(logsPath) }],
    },
  ];
  Menu.setApplicationMenu(Menu.buildFromTemplate(template));
}
