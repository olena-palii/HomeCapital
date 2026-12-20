import { Menu, dialog, shell } from 'electron';
import type { MenuItemConstructorOptions, MessageBoxOptions } from 'electron';
import { DATA_TRANSFER_FILES, DATA_TRANSFER_TABLES, FORMATS_FILE, RULES_FILE } from '@services';
import type { ExportAllResult, Services } from '@services';
import { log } from '@logger';
import { PRODUCT_NAME, appMenuOf } from './app-menu';

export type BackupMenu = {
  snapshotsFolder: string;
  backupName: () => string;
  create: (destPath: string) => void;
  restore: (file: string) => { ok: true } | { ok: false; message: string };
  reopen: () => void;
};

export type DemoMenu = {
  open: boolean;
  generating: boolean;
  openDemo: () => Promise<{ ok: true } | { ok: false; message: string }>;
  openOwn: () => void;
  remove: () => { ok: true } | { ok: false; message: string };
};

export type DataMenu = {
  dataTransfer: Services['dataTransfer'];
  backup: BackupMenu;
  demo: DemoMenu;
  onDataChanged: () => void;
};

async function show(options: MessageBoxOptions): Promise<number> {
  return (await dialog.showMessageBox(options)).response;
}

async function showIssues(title: string, result: { issues: { message: string }[] }): Promise<void> {
  const detail = result.issues.map((issue) => issue.message).join('\n');
  log.error(`${title} failed: ${detail}`);
  await show({ type: 'error', message: `${title} failed`, detail });
}

export function exportLines(result: Extract<ExportAllResult, { saved: true }>): string[] {
  return [
    ...DATA_TRANSFER_TABLES.filter((table) => result.rows[table] !== undefined).map(
      (table) => `${DATA_TRANSFER_FILES[table]}: ${result.rows[table]} exported`,
    ),
    `${FORMATS_FILE}: ${result.formats} exported`,
    `${RULES_FILE}: ${result.rules} exported`,
  ];
}

async function exportAll(data: DataMenu): Promise<void> {
  const result = await data.dataTransfer.exportAll();
  if (!result.ok) return showIssues('Export', result);
  if (!result.data.saved) return;
  const lines = exportLines(result.data);
  log.info(`Exported all data to ${result.data.path}: ${lines.join('; ')}`);
  await show({ type: 'info', message: 'Data exported', detail: [result.data.path, '', ...lines].join('\n') });
}

async function removeDemoData(demo: DemoMenu): Promise<void> {
  const response = await show({
    type: 'warning',
    message: 'Remove the demo data?',
    detail: 'The demo is deleted and your own data opens.',
    buttons: ['Remove Demo', 'Cancel'],
    defaultId: 1,
    cancelId: 1,
  });
  if (response !== 0) return;
  const removed = demo.remove();
  if (!removed.ok) await show({ type: 'error', message: 'Remove Demo failed', detail: removed.message });
}

async function removeOwnData(data: DataMenu): Promise<void> {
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

async function removeAll(data: DataMenu): Promise<void> {
  if (data.demo.open) return removeDemoData(data.demo);
  return removeOwnData(data);
}

async function openOrGenerateDemo(demo: DemoMenu): Promise<void> {
  const opened = await demo.openDemo();
  if (!opened.ok) await show({ type: 'error', message: 'The demo could not be opened', detail: opened.message });
}

async function createBackup(backup: BackupMenu): Promise<void> {
  const { canceled, filePath } = await dialog.showSaveDialog({
    defaultPath: backup.backupName(),
    filters: [{ name: 'Database', extensions: ['db'] }],
  });
  if (canceled || !filePath) return;
  backup.create(filePath);
  log.info(`Backup created at ${filePath}`);
}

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

function runReportingErrors(title: string, action: () => Promise<void>): void {
  action().catch((error: unknown) => {
    log.error(`${title} failed`, error);
    dialog.showErrorBox(`${title} failed`, error instanceof Error ? error.message : String(error));
  });
}

export function setAppMenu(logsPath: string, data: DataMenu): void {
  const canRestoreBackupIntoOwnDatabaseOnly = !data.demo.open;
  const macAppMenuNamedByProductNotPackage = process.platform === 'darwin' ? [appMenuOf(PRODUCT_NAME)] : [];
  const template: MenuItemConstructorOptions[] = [
    ...macAppMenuNamedByProductNotPackage,
    {
      label: 'File',
      submenu: [
        data.demo.open
          ? {
              label: 'Open My Data',
              enabled: !data.demo.generating,
              click: () => runReportingErrors('Open My Data', () => Promise.resolve(data.demo.openOwn())),
            }
          : {
              label: 'Open Demo',
              enabled: !data.demo.generating,
              click: () => runReportingErrors('Open Demo', () => openOrGenerateDemo(data.demo)),
            },
        { type: 'separator' },
        { label: 'Export All Data...', click: () => runReportingErrors('Export', () => exportAll(data)) },
        { label: 'Remove All Data...', click: () => runReportingErrors('Remove', () => removeAll(data)) },
        { type: 'separator' },
        { label: 'Create Backup...', click: () => runReportingErrors('Backup', () => createBackup(data.backup)) },
        {
          label: 'Restore Backup...',
          enabled: canRestoreBackupIntoOwnDatabaseOnly,
          click: () => runReportingErrors('Restore', () => restoreBackup(data.backup)),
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
