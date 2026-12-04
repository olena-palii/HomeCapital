import { app, BrowserWindow, dialog, ipcMain, net, screen } from 'electron';
import type { IpcMainInvokeEvent } from 'electron';
import { fileURLToPath, pathToFileURL } from 'node:url';
import path from 'node:path';
import { openDb } from '@db';
import { runMigrations } from '@db/migrator';
import { loadSeeds } from '@db/seed';
import { createServices, startServices } from '@services';
import { FrankfurterClient, YahooClient, setOnlineCheck } from '@services/clients';
import { forwardEvents, registerHandlers } from '@ipc';
import { setAppMenu } from './menu';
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
    webPreferences: {
      preload: path.join(__dirname, 'preload.mjs'),
    },
  });

  win.once('ready-to-show', () => win?.show());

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

void app.whenReady().then(() => {
  if (DEV_ICON) app.dock?.setIcon(DEV_ICON);
  const logsPath = app.getPath('logs');
  initLog(logsPath);
  log.info(
    `GrandCapital ${app.getVersion()} started (${process.platform} ${process.arch}, ${app.isPackaged ? 'packaged' : 'dev'})`,
  );
  setOnlineCheck(() => !app.commandLine.hasSwitch('offline') && net.isOnline());
  const dbPath = path.join(app.getPath('userData'), 'data.db');
  const migrationsFolder = path.join(app.getAppPath(), 'electron/db/migrations');
  const result = runMigrations(dbPath, migrationsFolder);
  if (!result.success) {
    log.error(`Migration failed: ${result.message}`);
    dialog.showErrorBox('Migration failed', result.message);
    app.quit();
    return;
  }
  if (result.databaseRestored) log.info('Database restored from backup');
  log.info(`Database ${result.newDatabaseCreated ? 'created' : 'found'} at ${dbPath}`);
  log.info(result.databaseMigrationApplied ? 'Migrations applied' : 'No new migrations');
  const db = openDb(dbPath);
  app.on('will-quit', () => db.close());
  const services = createServices(
    db,
    new FrankfurterClient(),
    undefined,
    chooseSavePath,
    chooseFolder,
    new YahooClient(),
  );
  if (result.newDatabaseCreated) loadSeeds(services, path.join(app.getAppPath(), 'electron/db/seed'));
  else log.info('Seeds skipped: database already existed');
  registerHandlers(ipcMain.handle.bind(ipcMain), services, isTrusted);
  forwardEvents(services, (channel) => {
    for (const window of BrowserWindow.getAllWindows()) {
      if (!window.isDestroyed() && !window.webContents.isDestroyed()) window.webContents.send(channel);
    }
  });
  setAppMenu(logsPath, {
    dataTransfer: services.dataTransfer,
    canReplace: !app.isPackaged,
    // Every page may show imported rows, so the windows load again.
    onDataChanged: () => {
      for (const window of BrowserWindow.getAllWindows()) {
        if (!window.isDestroyed() && !window.webContents.isDestroyed()) window.webContents.reload();
      }
    },
  });
  createWindow();
  void startServices(services);
});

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
