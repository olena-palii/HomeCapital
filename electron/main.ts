import { app, BrowserWindow, dialog, ipcMain, net, screen } from 'electron';
import type { IpcMainInvokeEvent } from 'electron';
import { fileURLToPath, pathToFileURL } from 'node:url';
import fs from 'node:fs';
import path from 'node:path';
import dayjs from 'dayjs';
import { createBackup, launchDatabase, openDb, restoreBackup, takeSnapshot } from '@db';
import type { DatabasePaths, LaunchChoice, LaunchProblem } from '@db';
import { loadSeeds } from '@db/seed';
import { createServices, startServices } from '@services';
import { FrankfurterClient, YahooClient, setOnlineCheck } from '@services/clients';
import { BACKUP_FAILED, forwardEvents, registerHandlers } from '@ipc';
import { BackupSchedule, backupChannels, backupFolder } from './backup-schedule';
import { setAppMenu } from './menu';
import { SettingsFile } from './settings-file';
import { initLog, log } from '@logger';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

// The built directory structure
//
// ├─┬─┬ dist
// │ │ └── index.html
// │ │
// │ ├─┬ dist-electron
// │ │ ├── main.js
// │ │ └── preload.mjs
// │
process.env.APP_ROOT = path.join(__dirname, '..');

// 🚧 Use ['ENV_NAME'] avoid vite:define plugin - Vite@2.x
export const VITE_DEV_SERVER_URL = process.env['VITE_DEV_SERVER_URL'];
export const MAIN_DIST = path.join(process.env.APP_ROOT, 'dist-electron');
export const RENDERER_DIST = path.join(process.env.APP_ROOT, 'dist');
// The app icon for development runs; a packaged app gets it from its bundle (electron-builder reads build/).
const DEV_ICON = VITE_DEV_SERVER_URL ? path.join(process.env.APP_ROOT, 'build/icon.png') : undefined;

// E2E runs keep the window hidden and the app out of the Dock, so a test run does not take over the screen.
// A packaged app always shows its window.
const E2E_HIDDEN = !app.isPackaged && process.env['E2E_HIDDEN'] === '1';
if (E2E_HIDDEN) app.dock?.hide();

// Where a development run keeps its data and logs. The main checkout keeps the folders of the system.
const GIT_PATH = path.join(process.env.APP_ROOT, '.git');
if (!app.isPackaged) {
  if (app.commandLine.hasSwitch('user-data-dir')) {
    // A run given its data folder, as an E2E test is, logs there too: its logs go away with the folder and do not
    // push the logs of real launches out.
    app.setPath('logs', path.join(app.getPath('userData'), 'logs'));
  } else if (fs.statSync(GIT_PATH, { throwIfNoEntry: false })?.isFile()) {
    // A run from a git worktree, where `.git` is a file, keeps both in the worktree itself, so branches with
    // different migrations do not share one database and both go away with the worktree.
    app.setPath('userData', path.join(process.env.APP_ROOT, '.dev-data'));
    app.setPath('logs', path.join(process.env.APP_ROOT, '.dev-logs'));
  }
}

let win: BrowserWindow | null;

/**
 * Whether a URL is the app's own page: the dev server in development, `dist/index.html` when packaged.
 * @param url - page URL.
 * @returns true for the app's page.
 */
function isAppPage(url: string): boolean {
  if (VITE_DEV_SERVER_URL) return new URL(url).origin === new URL(VITE_DEV_SERVER_URL).origin;
  return url.split('#')[0] === pathToFileURL(path.join(RENDERER_DIST, 'index.html')).href;
}

/**
 * Whether an IPC call comes from the app's own page.
 * @param event - the IPC call.
 * @returns true for the app's page.
 */
function isTrusted(event: IpcMainInvokeEvent): boolean {
  const url = event.senderFrame?.url;
  return url !== undefined && isAppPage(url);
}

/**
 * Logs a crash in the main process, tells the user, and quits: after an uncaught error the app state is unknown.
 * @param what - kind of crash.
 * @param err - the thrown value.
 */
function onCrash(what: string, err: unknown): void {
  log.error(what, err);
  dialog.showErrorBox('Unexpected error', err instanceof Error ? err.message : String(err));
  app.quit();
}

process.on('uncaughtException', (err) => onCrash('Uncaught exception', err));
process.on('unhandledRejection', (reason) => onCrash('Unhandled rejection', reason));
app.on('render-process-gone', (_event, _webContents, details) => {
  log.error(`Renderer process gone: ${details.reason}, exit code ${details.exitCode}`);
});

function createWindow() {
  // 1280 x 800 (user-interface.md 3.1), but never larger than the screen; Electron centers it.
  const workArea = screen.getPrimaryDisplay().workAreaSize;
  win = new BrowserWindow({
    width: Math.min(1280, workArea.width),
    height: Math.min(800, workArea.height),
    // The narrowest window in which the buttons of every dialog still fit in one row: the downloads of an import.
    minWidth: 600,
    minHeight: 400,
    icon: DEV_ICON,
    // Shown once the page has painted, in the background of its theme, and not as an empty white window before.
    show: false,
    ...(process.platform === 'darwin' && {
      titleBarStyle: 'hiddenInset',
      trafficLightPosition: { x: 16, y: 22 },
    }),
    webPreferences: {
      preload: path.join(__dirname, 'preload.mjs'),
      // A hidden window would otherwise slow its timers and animations down.
      backgroundThrottling: !E2E_HIDDEN,
    },
  });

  win.once('ready-to-show', () => {
    if (!E2E_HIDDEN) win?.show();
  });

  win.webContents.on('console-message', (details) => {
    if (details.level === 'error')
      log.error(`Renderer: ${details.message} (${details.sourceId}:${details.lineNumber})`);
  });

  // The window only ever shows the app's own page; reloading it stays allowed.
  win.webContents.on('will-navigate', (event) => {
    if (!isAppPage(event.url)) event.preventDefault();
  });
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));

  if (VITE_DEV_SERVER_URL) {
    void win.loadURL(VITE_DEV_SERVER_URL);
  } else {
    // win.loadFile('dist/index.html')
    void win.loadFile(path.join(RENDERER_DIST, 'index.html'));
  }
}

// Quit when all windows are closed, except on macOS. There, it's common
// for applications and their menu bar to stay active until the user quits
// explicitly with Cmd + Q.
app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
    win = null;
  }
});

app.on('activate', () => {
  // On OS X it's common to re-create a window in the app when the
  // dock icon is clicked and there are no other windows open.
  if (BrowserWindow.getAllWindows().length === 0) {
    createWindow();
  }
});

void app.whenReady().then(async () => {
  if (DEV_ICON) app.dock?.setIcon(DEV_ICON);
  const logsPath = app.getPath('logs');
  initLog(logsPath);
  log.info(
    `GrandCapital ${app.getVersion()} started (${process.platform} ${process.arch}, ${app.isPackaged ? 'packaged' : 'dev'})`,
  );
  setOnlineCheck(() => !app.commandLine.hasSwitch('offline') && net.isOnline());
  const dbPath = path.join(app.getPath('userData'), 'data.db');
  const paths: DatabasePaths = {
    dbPath,
    migrationsFolder: path.join(app.getAppPath(), 'electron/db/migrations'),
    snapshotsFolder: path.join(app.getPath('userData'), 'snapshots'),
  };
  const result = await launchDatabase(paths, (problem) => askLaunch(problem, paths.snapshotsFolder));
  if (!result.ready) {
    log.info('Quit: the database was not updated');
    app.quit();
    return;
  }
  log.info(`Database ${result.newDatabaseCreated ? 'created' : 'found'} at ${dbPath}`);
  const send = (channel: string, ...args: unknown[]) => {
    for (const window of BrowserWindow.getAllWindows()) {
      if (!window.isDestroyed() && !window.webContents.isDestroyed()) window.webContents.send(channel, ...args);
    }
  };
  // Kept on the computer, not in the database, so a restore keeps them; a backup is made on a connection of its own.
  const schedule = new BackupSchedule({
    settings: new SettingsFile(path.join(app.getPath('userData'), 'settings.json'), 'backups'),
    create: (destPath) => createBackup(dbPath, destPath),
    version: app.getVersion(),
    now: () => new Date(),
    files: backupFolder,
  });
  schedule.onFailed((message) => send(BACKUP_FAILED, message));
  const backups = backupChannels(schedule, chooseFolder);
  // Every page may show other rows, so the windows load again.
  const reloadWindows = () => {
    for (const window of BrowserWindow.getAllWindows()) {
      if (!window.isDestroyed() && !window.webContents.isDestroyed()) window.webContents.reload();
    }
  };
  let db = openDb(dbPath);
  app.on('will-quit', () => db.close());
  let channels: string[] = [];

  /**
   * Builds the services on the open database and connects them: IPC handlers, events, the File menu, and the first
   * syncs, which run in the background.
   * @param seed - whether this launch created the database, so its seed data is loaded.
   */
  const start = (seed: boolean): void => {
    const services = createServices(
      db,
      new FrankfurterClient(),
      undefined,
      chooseSavePath,
      chooseFolder,
      new YahooClient(),
      () => {
        const snapshot = takeSnapshot(paths);
        log.info(`Snapshot taken: ${snapshot.path}`);
      },
    );
    if (seed) loadSeeds(services, path.join(app.getAppPath(), 'electron/db/seed'));
    else log.info('Seeds skipped: database already existed');
    channels = registerHandlers(ipcMain.handle.bind(ipcMain), services, isTrusted, backups);
    forwardEvents(services, send);
    setAppMenu(logsPath, {
      dataTransfer: services.dataTransfer,
      backup: {
        snapshotsFolder: paths.snapshotsFolder,
        backupName: () => `grand-capital-${dayjs().format('YYYY-MM-DD')}-${app.getVersion()}.db`,
        create: (destPath) => createBackup(dbPath, destPath),
        // The connection is closed right before the swap; a swap that fails leaves the database in its place, and
        // the app works on it again.
        restore: (file) => {
          let closed = false;
          try {
            return restoreBackup(file, paths, () => {
              db.close();
              closed = true;
            });
          } catch (err) {
            if (closed) reopen();
            throw err;
          }
        },
        reopen,
      },
      onDataChanged: reloadWindows,
    });
    // A download of the services of a database that was swapped out fails on its closed connection: only logged.
    startServices(services).catch((err: unknown) => log.error(`Start sync failed: ${String(err)}`));
  };

  /** Works on the restored database without starting the app again: new services, handlers, and pages. */
  const reopen = (): void => {
    for (const channel of channels) ipcMain.removeHandler(channel);
    db = openDb(dbPath);
    start(false);
    reloadWindows();
  };

  start(result.newDatabaseCreated);
  createWindow();
  // The check after the start waits for the page, so the toast of a failure has a page to show it on.
  win?.webContents.once('did-finish-load', () => checkBackup(schedule));
  setInterval(() => checkBackup(schedule), BACKUP_CHECK_MS);
});

/** How often a running app checks whether a scheduled backup is due: every hour. */
const BACKUP_CHECK_MS = 60 * 60 * 1000;

/**
 * Makes the scheduled backup when it is due. A failure of the backup is kept in its state; anything else thrown is
 * logged, never left to crash the app.
 * @param schedule - the scheduled backups.
 */
function checkBackup(schedule: BackupSchedule): void {
  try {
    schedule.tick();
  } catch (err) {
    log.error('Scheduled backup check failed', err);
  }
}

/**
 * Asks where to save a file with the system save dialog, attached to the app window.
 * @param defaultName - file name the dialog starts with; its extension (`csv`, `png`) gives the file type of the dialog.
 * @returns the chosen path, or `null` when the user cancels.
 */
async function chooseSavePath(defaultName: string): Promise<string | null> {
  const extension = path.extname(defaultName).slice(1).toLowerCase();
  // A name without an extension gets a dialog without a file type.
  const filters = extension ? [{ name: extension.toUpperCase(), extensions: [extension] }] : [];
  const options = { defaultPath: defaultName, filters };
  const { canceled, filePath } = win ? await dialog.showSaveDialog(win, options) : await dialog.showSaveDialog(options);
  return canceled || !filePath ? null : filePath;
}

/**
 * Asks for a folder of data files with the system folder dialog, attached to the app window.
 * @returns the chosen folder, or `null` when the user cancels.
 */
async function chooseFolder(): Promise<string | null> {
  const options = { properties: ['openDirectory' as const, 'createDirectory' as const] };
  const { canceled, filePaths } = win
    ? await dialog.showOpenDialog(win, options)
    : await dialog.showOpenDialog(options);
  return canceled || filePaths.length === 0 ? null : filePaths[0];
}

/** `05.12.2026 14:02`: the time of a snapshot as the launch box shows it. */
const SNAPSHOT_TIME = 'DD.MM.YYYY HH:mm';

/**
 * Asks with a system message box what to do about a database this version cannot use. Choose a File... opens the
 * file dialog in the snapshots folder; cancelling it shows the box again.
 * @param problem - why the database cannot be used, the last snapshot that fits, and why a chosen file was refused.
 * @param snapshotsFolder - folder the file dialog opens in.
 * @returns the choice.
 */
async function askLaunch(problem: LaunchProblem, snapshotsFolder: string): Promise<LaunchChoice> {
  log.warn(`Database cannot be updated: ${problem.reason}${problem.refused ? ` Refused: ${problem.refused}` : ''}`);
  const { lastSnapshot } = problem;
  const choices = lastSnapshot ? (['last', 'file', 'quit'] as const) : (['file', 'quit'] as const);
  const labels = { last: 'Restore Last', file: 'Choose a File...', quit: 'Quit' };
  const restore = lastSnapshot
    ? [
        `The last snapshot was made on ${dayjs(lastSnapshot.madeAt).format(SNAPSHOT_TIME)}.`,
        'Restore it, or choose an earlier snapshot or a backup file.',
        'The current database is kept as a snapshot.',
      ].join('\n')
    : 'No snapshot fits this version. Choose a backup file.';
  const detail = [...(problem.refused ? [problem.refused] : []), problem.reason, restore].join('\n\n');
  for (;;) {
    const { response } = await dialog.showMessageBox({
      type: 'warning',
      message: 'The database cannot be updated to this version',
      detail,
      buttons: choices.map((choice) => labels[choice]),
      defaultId: 0,
      cancelId: choices.length - 1,
    });
    const choice = choices[response];
    if (choice !== 'file') return { kind: choice };
    const { canceled, filePaths } = await dialog.showOpenDialog({
      defaultPath: snapshotsFolder,
      properties: ['openFile'],
      filters: [{ name: 'Database', extensions: ['db'] }],
    });
    if (!canceled && filePaths.length > 0) return { kind: 'file', path: filePaths[0] };
  }
}
