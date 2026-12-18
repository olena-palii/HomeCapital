import { Menu, dialog, shell } from 'electron';
import type { MenuItemConstructorOptions, MessageBoxOptions } from 'electron';
import { DATA_TRANSFER_FILES, DATA_TRANSFER_TABLES, FORMATS_FILE, RULES_FILE } from '@services';
import type { ExportAllResult, Services } from '@services';
import { log } from '@logger';
import { PRODUCT_NAME, appMenuOf } from './app-menu';

/** What the File menu needs of the database file: its backups and the folder of its snapshots. */
export type BackupMenu = {
  /** Folder the file dialog of Restore Backup opens in. */
  snapshotsFolder: string;
  /** Name the save dialog of Create Backup starts with. */
  backupName: () => string;
  /** Writes a backup of the database to the path. */
  create: (destPath: string) => void;
  /** Puts a backup in place of the database. */
  restore: (file: string) => { ok: true } | { ok: false; message: string };
  /** Works on the restored database: the services and the pages load it, without starting the app again. */
  reopen: () => void;
};

/** What the File menu needs of the demo: whether it is open, and the switches to it and back. */
export type DemoMenu = {
  open: boolean;
  /** While the demo is generated: its menu items are disabled. */
  generating: boolean;
  /** Opens the demo, generated first when there is none; a failure is the message to show. */
  openDemo: () => Promise<{ ok: true } | { ok: false; message: string }>;
  openOwn: () => void;
  /** Deletes the demo and opens the own database. */
  remove: () => { ok: true } | { ok: false; message: string };
};

/** What the File menu needs: the demo, the export and removal of all data, the backups, and a way to show changed data. */
export type DataMenu = {
  dataTransfer: Services['dataTransfer'];
  backup: BackupMenu;
  demo: DemoMenu;
  /** Called after a removal or a restore changed stored data. */
  onDataChanged: () => void;
};

/** Shows a system message box. */
async function show(options: MessageBoxOptions): Promise<number> {
  return (await dialog.showMessageBox(options)).response;
}

/** Shows the issues of a failed transfer. */
async function showIssues(title: string, result: { issues: { message: string }[] }): Promise<void> {
  const detail = result.issues.map((issue) => issue.message).join('\n');
  log.error(`${title} failed: ${detail}`);
  await show({ type: 'error', message: `${title} failed`, detail });
}

/**
 * Lines of an export result, one per table.
 * @param result - a finished export.
 * @returns for example `expenses.csv: 412 exported`.
 */
export function exportLines(result: Extract<ExportAllResult, { saved: true }>): string[] {
  return [
    ...DATA_TRANSFER_TABLES.filter((table) => result.rows[table] !== undefined).map(
      (table) => `${DATA_TRANSFER_FILES[table]}: ${result.rows[table]} exported`,
    ),
    `${FORMATS_FILE}: ${result.formats} exported`,
    `${RULES_FILE}: ${result.rules} exported`,
  ];
}

/** Runs an export and shows its result. */
async function exportAll(data: DataMenu): Promise<void> {
  const result = await data.dataTransfer.exportAll();
  if (!result.ok) return showIssues('Export', result);
  if (!result.data.saved) return;
  const lines = exportLines(result.data);
  log.info(`Exported all data to ${result.data.path}: ${lines.join('; ')}`);
  await show({ type: 'info', message: 'Data exported', detail: [result.data.path, '', ...lines].join('\n') });
}

/**
 * Asks to confirm, then removes all data and shows the empty pages. While the demo is open it removes the demo, as
 * Remove Demo does: the own database is never touched from the demo.
 */
async function removeAll(data: DataMenu): Promise<void> {
  if (data.demo.open) {
    const response = await show({
      type: 'warning',
      message: 'Remove the demo data?',
      detail: 'The demo is deleted and your own data opens.',
      buttons: ['Remove Demo', 'Cancel'],
      defaultId: 1,
      cancelId: 1,
    });
    if (response !== 0) return;
    const removed = data.demo.remove();
    if (!removed.ok) await show({ type: 'error', message: 'Remove Demo failed', detail: removed.message });
    return;
  }
  const response = await show({
    type: 'warning',
    message: 'Remove all your data? This is your own database, not the demo.',
    detail:
      'Every record, account, institution, category, and rate is deleted. The current database is kept as a snapshot.',
    buttons: ['Remove', 'Cancel'],
    defaultId: 1,
    cancelId: 1,
  });
  if (response !== 0) return;
  const result = data.dataTransfer.removeAll();
  if (!result.ok) return showIssues('Remove', result);
  log.info('Removed all data');
  data.onDataChanged();
}

/** Opens the demo; a demo that could not be made is told, and the app stays where it was. */
async function openDemo(demo: DemoMenu): Promise<void> {
  const opened = await demo.openDemo();
  if (!opened.ok) await show({ type: 'error', message: 'The demo could not be opened', detail: opened.message });
}

/** Asks where to save a backup of the database and writes it there. */
async function createBackup(backup: BackupMenu): Promise<void> {
  const { canceled, filePath } = await dialog.showSaveDialog({
    defaultPath: backup.backupName(),
    filters: [{ name: 'Database', extensions: ['db'] }],
  });
  if (canceled || !filePath) return;
  backup.create(filePath);
  log.info(`Backup created at ${filePath}`);
}

/** Asks for a backup or a snapshot, puts it in place of the database, and shows its data. */
async function restoreBackup(backup: BackupMenu): Promise<void> {
  const { canceled, filePaths } = await dialog.showOpenDialog({
    defaultPath: backup.snapshotsFolder,
    properties: ['openFile'],
    filters: [{ name: 'Database', extensions: ['db'] }],
  });
  if (canceled || filePaths.length === 0) return;
  const result = backup.restore(filePaths[0]);
  if (!result.ok) {
    log.warn(`Backup ${filePaths[0]} not restored: ${result.message}`);
    await show({ type: 'warning', message: 'The backup was not restored', detail: result.message });
    return;
  }
  log.info(`Backup ${filePaths[0]} restored`);
  backup.reopen();
}

/** Runs a menu action; a thrown error is logged and shown, never left unhandled. */
function run(title: string, action: () => Promise<void>): void {
  action().catch((error: unknown) => {
    log.error(`${title} failed`, error);
    dialog.showErrorBox(`${title} failed`, error instanceof Error ? error.message : String(error));
  });
}

/**
 * Sets the native app menu: the standard sections, File with the demo, the export and removal of all data, and the
 * backups of the database, and Help -> Open Logs Folder.
 * @param logsPath - folder the log files are written to.
 * @param data - what the File menu works with.
 */
export function setAppMenu(logsPath: string, data: DataMenu): void {
  const template: MenuItemConstructorOptions[] = [
    // Built by hand: the role `appMenu` names its items by `app.name`, the name of the package.
    ...(process.platform === 'darwin' ? [appMenuOf(PRODUCT_NAME)] : []),
    {
      label: 'File',
      submenu: [
        data.demo.open
          ? {
              label: 'Open My Data',
              enabled: !data.demo.generating,
              click: () => run('Open My Data', () => Promise.resolve(data.demo.openOwn())),
            }
          : {
              label: 'Open Demo',
              enabled: !data.demo.generating,
              click: () => run('Open Demo', () => openDemo(data.demo)),
            },
        { type: 'separator' },
        { label: 'Export All Data...', click: () => run('Export', () => exportAll(data)) },
        { label: 'Remove All Data...', click: () => run('Remove', () => removeAll(data)) },
        { type: 'separator' },
        { label: 'Create Backup...', click: () => run('Backup', () => createBackup(data.backup)) },
        {
          label: 'Restore Backup...',
          // A backup is restored into the own database only.
          enabled: !data.demo.open,
          click: () => run('Restore', () => restoreBackup(data.backup)),
        },
      ],
    },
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
