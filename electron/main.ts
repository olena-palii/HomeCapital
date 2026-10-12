import { app, BrowserWindow, dialog, net } from 'electron';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { runMigrations } from './db/migrator';
import { seedNewDatabase } from './db/seed';
import { setOnlineCheck } from './services/clients';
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

process.env.VITE_PUBLIC = VITE_DEV_SERVER_URL ? path.join(process.env.APP_ROOT, 'public') : RENDERER_DIST;

let win: BrowserWindow | null;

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
  win = new BrowserWindow({
    icon: path.join(process.env.VITE_PUBLIC, 'electron-vite.svg'),
    webPreferences: {
      preload: path.join(__dirname, 'preload.mjs'),
    },
  });

  win.webContents.on('console-message', (details) => {
    if (details.level === 'error')
      log.error(`Renderer: ${details.message} (${details.sourceId}:${details.lineNumber})`);
  });

  // Test active push message to Renderer-process.
  win.webContents.on('did-finish-load', () => {
    win?.webContents.send('main-process-message', new Date().toLocaleString());
  });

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
  const logsPath = app.getPath('logs');
  initLog(logsPath);
  log.info(
    `GrandCapital ${app.getVersion()} started (${process.platform} ${process.arch}, ${app.isPackaged ? 'packaged' : 'dev'})`,
  );
  setAppMenu(logsPath);
  setOnlineCheck(() => net.isOnline());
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
  if (result.newDatabaseCreated) seedNewDatabase(dbPath, path.join(app.getAppPath(), 'electron/db/seed'));
  else log.info('Seeds skipped: database already existed');
  createWindow();
});
