import { Menu, dialog, shell } from 'electron';
import type { MenuItemConstructorOptions, MessageBoxOptions } from 'electron';
import { DATA_TRANSFER_FILES, DATA_TRANSFER_TABLES, FORMATS_FILE, RULES_FILE } from '@services';
import type { ExportAllResult, ImportAllResult, Result, Services } from '@services';
import { log } from '@logger';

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

/** What the File menu needs: the transfer of all data, the backups, and a way to show changed data. */
export type DataMenu = {
  dataTransfer: Services['dataTransfer'];
  backup: BackupMenu;
  /** Called after an import or a removal changed stored data. */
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

/**
 * Lines of an import result, one per table that had a file.
 * @param result - a finished import.
 * @returns for example `expenses.csv: 412 imported, 3 duplicates, 0 failed`.
 */
export function importLines(result: Extract<ImportAllResult, { opened: true }>): string[] {
  const tables = DATA_TRANSFER_TABLES.flatMap((table) => {
    const counts = result.tables[table];
    if (!counts) return [];
    const updated = counts.updated > 0 ? `, ${counts.updated} updated` : '';
    return [
      `${DATA_TRANSFER_FILES[table]}: ${counts.imported} imported${updated}, ${counts.duplicates} duplicates, ${counts.failed} failed`,
    ];
  });
  const { formats, rules } = result;
  const lines = [...tables];
  if (formats) {
    const line = formats.ok
      ? `${formats.data.imported} imported, ${formats.data.existing.length} skipped`
      : formats.issues.map((issue) => issue.message).join('; ');
    lines.push(`${FORMATS_FILE}: ${line}`);
  }
  if (rules) {
    const line = rules.ok
      ? `${rules.data.imported} imported, ${rules.data.existing.length + rules.data.duplicates} skipped, ${rules.data.failed.length} failed`
      : rules.issues.map((issue) => issue.message).join('; ');
    lines.push(`${RULES_FILE}: ${line}`);
  }
  return lines;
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

/** Shows the result of an import, after the app window loaded the imported data. */
async function showImported(data: DataMenu, result: Result<ImportAllResult>): Promise<void> {
  if (!result.ok) return showIssues('Import', result);
  if (!result.data.opened) return;
  data.onDataChanged();
  const lines = importLines(result.data);
  log.info(`Imported all data from ${result.data.path}: ${lines.join('; ')}`);
  await show({ type: 'info', message: 'Data imported', detail: [result.data.path, '', ...lines].join('\n') });
}

/** Asks to confirm, then removes all data and shows the empty pages. */
async function removeAll(data: DataMenu): Promise<void> {
  const response = await show({
    type: 'warning',
    message: 'Remove all data?',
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
 * Sets the native app menu: the standard sections, File with the export, import, and removal of all data and the
 * backups of the database, and Help -> Open Logs Folder.
 * @param logsPath - folder the log files are written to.
 * @param data - what the File menu works with.
 */
export function setAppMenu(logsPath: string, data: DataMenu): void {
  const template: MenuItemConstructorOptions[] = [
    ...(process.platform === 'darwin' ? [{ role: 'appMenu' as const }] : []),
    {
      label: 'File',
      submenu: [
        { label: 'Export All Data...', click: () => run('Export', () => exportAll(data)) },
        {
          label: 'Import All Data...',
          click: () => run('Import', async () => showImported(data, await data.dataTransfer.importAll())),
        },
        { label: 'Remove All Data...', click: () => run('Remove', () => removeAll(data)) },
        { type: 'separator' },
        { label: 'Create Backup...', click: () => run('Backup', () => createBackup(data.backup)) },
        { label: 'Restore Backup...', click: () => run('Restore', () => restoreBackup(data.backup)) },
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
