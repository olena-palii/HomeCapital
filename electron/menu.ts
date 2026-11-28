import { Menu, dialog, shell } from 'electron';
import type { MenuItemConstructorOptions, MessageBoxOptions } from 'electron';
import { DATA_TRANSFER_FILES, DATA_TRANSFER_LINK_FILES, DATA_TRANSFER_TABLES } from '@services';
import type { ExportAllResult, ImportAllResult, Result, Services } from '@services';
import { log } from '@logger';

/** What the File menu needs: the transfer of all data, and a way to show the imported data. */
export type DataMenu = {
  dataTransfer: Services['dataTransfer'];
  /** Whether `Import and Replace All Data...` is offered; only in a development run. */
  canReplace: boolean;
  /** Called after an import changed stored data. */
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
  return DATA_TRANSFER_TABLES.filter((table) => result.rows[table] !== undefined).map(
    (table) => `${DATA_TRANSFER_FILES[table]}: ${result.rows[table]} exported`,
  );
}

/**
 * Lines of an import result, one per table that had a file.
 * @param result - a finished import.
 * @returns for example `expenses.csv: 412 imported, 3 duplicates, 0 failed`, and for a file of links
 * `refs_commissions.csv: 12 linked, 0 failed`.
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
  const links = (Object.keys(DATA_TRANSFER_LINK_FILES) as (keyof typeof DATA_TRANSFER_LINK_FILES)[]).flatMap((kind) => {
    const counts = result.links[kind];
    return counts ? [`${DATA_TRANSFER_LINK_FILES[kind]}: ${counts.linked} linked, ${counts.failed} failed`] : [];
  });
  return [...tables, ...links];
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
  const found = importLines(result.data);
  // Only a replace gets here without files: it deleted the records and had nothing to import.
  const lines = found.length > 0 ? found : ['No data files found: the stored records were deleted.'];
  log.info(`Imported all data from ${result.data.path}: ${lines.join('; ')}`);
  await show({ type: 'info', message: 'Data imported', detail: [result.data.path, '', ...lines].join('\n') });
}

/** Asks to confirm, then replaces all data with a folder. */
async function replaceAll(data: DataMenu): Promise<void> {
  const response = await show({
    type: 'warning',
    message: 'Replace all data?',
    detail: 'Every stored record is deleted before the import.',
    buttons: ['Cancel', 'Replace'],
    defaultId: 0,
    cancelId: 0,
  });
  if (response === 1) await showImported(data, await data.dataTransfer.replaceAll());
}

/** Runs a menu action; a thrown error is logged and shown, never left unhandled. */
function run(title: string, action: () => Promise<void>): void {
  action().catch((error: unknown) => {
    log.error(`${title} failed`, error);
    dialog.showErrorBox(`${title} failed`, error instanceof Error ? error.message : String(error));
  });
}

/**
 * Sets the native app menu: the standard sections, File with the export and import of all data, and
 * Help -> Open Logs Folder.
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
        ...(data.canReplace
          ? [{ label: 'Import and Replace All Data...', click: () => run('Import', () => replaceAll(data)) }]
          : []),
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
