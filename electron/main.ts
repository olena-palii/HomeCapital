import { app, BrowserWindow, dialog, ipcMain, net, screen } from 'electron';
import type { IpcMainInvokeEvent } from 'electron';
import { fileURLToPath, pathToFileURL } from 'node:url';
import fs from 'node:fs';
import path from 'node:path';
import dayjs from 'dayjs';
import { createBackup, launchDatabase, openDb, restoreBackup, takeSnapshot } from '@db';
import type { DatabasePaths, DrizzleDB, LaunchChoice, LaunchProblem } from '@db';
import { loadSeeds } from '@db/seed';
import { createServices, startServices, stopServices } from '@services';
import { FrankfurterClient, YahooClient, setOnlineCheck } from '@services/clients';
import { BACKUP_FAILED, DEMO_GENERATING, forwardEvents, registerHandlers } from '@ipc';
import type { Result, Services } from '@services';
import { BackupSchedule, backupChannels, backupFolder } from './backup-schedule';
import { PRODUCT_NAME } from './app-menu';
import { OLD_NAME, moveOldFolder } from './data-folder';
import { DemoDatabase, demoChannels } from './demo/demo-database';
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

/**
 * The data and the logs of an older version are in the folders of its name, `grand-capital`: on the first start of the
 * name `home-capital` they move to its folders, each with one rename, before anything opens a file in them. Only the
 * folders of the system move, never a folder given by `--user-data-dir` or that of a worktree. On Windows and Linux the
 * logs are in the folder of the data; on macOS in `~/Library/Logs`. A rename that fails leaves the old folder as it is,
 * and the app starts on the new empty one. The lines are logged once the log is open.
 */
function moveOldFolders(): string[] {
  const userData = app.getPath('userData');
  if (userData !== path.join(app.getPath('appData'), app.getName())) return [];
  const moves: [string, string, string][] = [['data', path.join(app.getPath('appData'), OLD_NAME), userData]];
  // The folder of the logs is not read through `app.getPath('logs')`, which makes the folder when it is not there.
  const logs = (name: string) => path.join(app.getPath('home'), 'Library', 'Logs', name);
  if (process.platform === 'darwin') moves.push(['logs', logs(OLD_NAME), logs(app.getName())]);
  return moves.flatMap(([what, from, to]) => {
    const moved = moveOldFolder(from, to);
    if (moved.moved) return [`Moved the ${what} folder ${from} to ${to}`];
    if (moved.reason === 'failed') return [`The ${what} folder ${from} was not moved to ${to}: ${moved.message}`];
    return [];
  });
}
const folderMoves = moveOldFolders();

// One app per data folder: a second start would open the same database and settings.json. The lock is kept in the
// folder of the data, so it is taken after the move, which a lock taken first would stop by making the new folder.
// A start given its own `--user-data-dir`, as the E2E tests and the screenshots are, has a lock of its own.
const primary = app.requestSingleInstanceLock();
// The second start quits before the app is ready: it opens no log, database, or settings file.
if (!primary) app.exit(0);

// About of the app menu names the product, not `app.name`, which stays the name of the package and of the data folder.
app.setAboutPanelOptions({ applicationName: PRODUCT_NAME, applicationVersion: app.getVersion() });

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

// A second start shows the window of this one: restored when it is minimized, made when none is open.
app.on('second-instance', () => {
  if (!win || win.isDestroyed()) {
    if (app.isReady()) createWindow();
    return;
  }
  // A test run keeps its window hidden.
  if (E2E_HIDDEN) return;
  if (win.isMinimized()) win.restore();
  win.show();
  win.focus();
});

void app.whenReady().then(async () => {
  if (!primary) return;
  if (DEV_ICON) app.dock?.setIcon(DEV_ICON);
  const logsPath = app.getPath('logs');
  initLog(logsPath);
  log.info(
    `${PRODUCT_NAME} ${app.getVersion()} started (${process.platform} ${process.arch}, ${app.isPackaged ? 'packaged' : 'dev'})`,
  );
  for (const line of folderMoves) (line.startsWith('Moved') ? log.info : log.error)(line);
  setOnlineCheck(() => !app.commandLine.hasSwitch('offline') && net.isOnline());
  const userData = app.getPath('userData');
  const migrationsFolder = path.join(app.getAppPath(), 'electron/db/migrations');
  const seedDir = path.join(app.getAppPath(), 'electron/db/seed');
  const settingsPath = path.join(userData, 'settings.json');
  /** The services of a database; the app and the generation of the demo build them alike. */
  const servicesOf = (opened: DrizzleDB) =>
    createServices(opened, new FrankfurterClient(), undefined, chooseSavePath, chooseFolder, new YahooClient(), () => {
      const snapshot = takeSnapshot(paths);
      log.info(`Snapshot taken: ${snapshot.path}`);
    });
  // The file the app works on: the own database, or the demo while it is open. Set by the demo before the start too.
  let dbPath = path.join(userData, 'data.db');
  let running = false;
  const demo = new DemoDatabase({
    folder: userData,
    migrationsFolder,
    seedDir,
    settings: new SettingsFile(settingsPath, 'demo'),
    services: servicesOf,
    today: () => dayjs().format('YYYY-MM-DD'),
    switchTo: (file) => {
      dbPath = file;
      if (running) switchDatabase();
    },
  });
  const ownPaths: DatabasePaths = {
    dbPath: demo.ownPath,
    migrationsFolder,
    snapshotsFolder: path.join(userData, 'snapshots'),
  };
  // Snapshots and restores are of the own database only: Restore Backup is off and Remove All Data removes the demo
  // while the demo is open.
  const paths = ownPaths;
  // The app starts on the database it was on when it closed; a demo that cannot be made opens the own database.
  if (demo.isOpen()) {
    const opened = demo.open();
    if (!opened.ok) {
      log.error(`Demo not opened at start: ${opened.issues.map((issue) => issue.message).join('; ')}`);
      demo.openOwn();
    }
  }
  let seed = false;
  if (!demo.isOpen()) {
    const result = await launchDatabase(ownPaths, (problem) => askLaunch(problem, ownPaths.snapshotsFolder));
    if (!result.ready) {
      log.info('Quit: the database was not updated');
      app.quit();
      return;
    }
    seed = result.newDatabaseCreated;
    log.info(`Database ${seed ? 'created' : 'found'} at ${dbPath}`);
  } else log.info(`Demo opened at ${dbPath}`);
  // The launch that created the own database, as its seeds are loaded, asks once whether to look at the demo first.
  demo.launched(seed);
  const send = (channel: string, ...args: unknown[]) => {
    for (const window of BrowserWindow.getAllWindows()) {
      if (!window.isDestroyed() && !window.webContents.isDestroyed()) window.webContents.send(channel, ...args);
    }
  };
  // Kept on the computer, not in the database, so a restore keeps them; a backup is made on a connection of its own.
  // They are paused while the demo is open, so a backup is always of the own database.
  const schedule = new BackupSchedule({
    settings: new SettingsFile(settingsPath, 'backups'),
    create: (destPath) => createBackup(ownPaths.dbPath, destPath),
    version: app.getVersion(),
    now: () => new Date(),
    files: backupFolder,
  });
  schedule.onFailed((message) => send(BACKUP_FAILED, message));
  const backups = backupChannels(schedule, chooseFolder);
  // `--screenshots`, given only on the command line by `npm run screenshots`, hides the demo bar and the notices of the
  // demo: the pages are told the own data is open.
  const demoIpc = app.commandLine.hasSwitch('screenshots')
    ? { ...demoChannels(demo, () => generateAndOpen()), state: () => ({ open: false, welcome: false }) }
    : demoChannels(demo, () => generateAndOpen());
  // Every page may show other rows, so the windows load again.
  const reloadWindows = () => {
    for (const window of BrowserWindow.getAllWindows()) {
      if (!window.isDestroyed() && !window.webContents.isDestroyed()) window.webContents.reload();
    }
  };
  let db = openDb(dbPath);
  app.on('will-quit', () => db.close());
  let channels: string[] = [];
  /** The services of the open database, stopped before it is closed. */
  let current: Services | null = null;
  /** A menu action that failed with the issues of a result: their messages. */
  const outcome = (result: Result<void>) =>
    result.ok ? { ok: true as const } : { ok: false as const, message: result.issues.map((i) => i.message).join('\n') };

  // While the demo is generated its menu items are disabled; the menu is built again when it ends.
  let generating = false;
  let showMenu = (): void => {};
  /**
   * Opens the demo. A generation blocks the main process, so the windows are first told to show that it is
   * generating, and it starts once they have painted it.
   */
  const generateAndOpen = async (): Promise<Result<void>> => {
    if (demo.willGenerate()) {
      generating = true;
      showMenu();
      send(DEMO_GENERATING, true);
      await painted();
    }
    try {
      return demo.open();
    } finally {
      if (generating) {
        generating = false;
        send(DEMO_GENERATING, false);
        showMenu();
      }
    }
  };

  /**
   * Builds the services on the open database and connects them: IPC handlers, events, the File menu, and the first
   * syncs, which run in the background.
   * @param seedNew - whether this launch created the database, so its seed data is loaded.
   */
  const start = (seedNew: boolean): void => {
    const services = servicesOf(db);
    current = services;
    if (seedNew) loadSeeds(services, seedDir);
    else log.info('Seeds skipped: database already existed');
    schedule.pause(demo.isOpen());
    channels = registerHandlers(ipcMain.handle.bind(ipcMain), services, isTrusted, backups, demoIpc);
    forwardEvents(services, send);
    showMenu = () =>
      setAppMenu(logsPath, {
        dataTransfer: services.dataTransfer,
        demo: {
          open: demo.isOpen(),
          generating,
          openDemo: async () => outcome(await generateAndOpen()),
          openOwn: () => demo.openOwn(),
          remove: () => outcome(demo.remove()),
        },
        backup: {
          snapshotsFolder: paths.snapshotsFolder,
          backupName: () => `home-capital-${dayjs().format('YYYY-MM-DD')}-${app.getVersion()}.db`,
          // Always of the own database: a backup of the demo is no backup of the data of the user.
          create: (destPath) => createBackup(ownPaths.dbPath, destPath),
          // The connection is closed right before the swap; a swap that fails leaves the database in its place, and
          // the app works on it again.
          restore: (file) => {
            let closed = false;
            try {
              return restoreBackup(file, paths, () => {
                stopServices(services);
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
    showMenu();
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

  /** Works on the database `dbPath` names now, the demo or the own one, as a restore reopens a database. */
  const switchDatabase = (): void => {
    // The downloads of the services of the database left end without writing it once it is closed.
    if (current) stopServices(current);
    db.close();
    reopen();
  };

  start(seed);
  running = true;
  createWindow();
  // The check after the start waits for the page, so the toast of a failure has a page to show it on.
  win?.webContents.once('did-finish-load', () => checkBackup(schedule));
  setInterval(() => checkBackup(schedule), BACKUP_CHECK_MS);
});

/** How long the windows are given at most to paint a change before the main process goes on. */
const PAINT_WAIT_MS = 1000;

/**
 * Waits until every window has painted what it was last sent: two animation frames of its page, or `PAINT_WAIT_MS`.
 */
async function painted(): Promise<void> {
  const frames = 'new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve(true))))';
  await Promise.all(
    BrowserWindow.getAllWindows()
      .filter((window) => !window.isDestroyed() && !window.webContents.isDestroyed())
      .map((window) =>
        Promise.race([
          window.webContents.executeJavaScript(frames).catch(() => undefined),
          new Promise((resolve) => setTimeout(resolve, PAINT_WAIT_MS)),
        ]),
      ),
  );
}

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
