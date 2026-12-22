import { app, BrowserWindow, dialog, ipcMain, net, safeStorage, screen, shell } from 'electron';
import electronUpdater from 'electron-updater';
import type { IpcMainInvokeEvent } from 'electron';
import { fileURLToPath, pathToFileURL } from 'node:url';
import fs from 'node:fs';
import path from 'node:path';
import dayjs from 'dayjs';
import { createBackup, launchDatabase, openDb, restoreBackup, takeSnapshot } from '@db';
import type { DatabasePaths, DrizzleDB, LaunchChoice, LaunchProblem } from '@db';
import { loadSeeds } from '@db/seed';
import { createServices, startServices, stopServices } from '@services';
import type { SecretStore } from '@services';
import { MonobankClient } from '@services/clients/banks/monobank';
import { WiseClient } from '@services/clients/banks/wise';
import { FrankfurterClient, YahooClient, setOnlineCheck } from '@services/clients';
import { claudeDesktopConfigFile, mcpChannels } from './mcp/channels';
import { McpSettings } from './mcp/settings';
import { McpSocket, socketPathFor } from './mcp/socket';
import { McpTools } from './mcp/tools';
import { BACKUP_FAILED, DEMO_GENERATING, UPDATE_CHANGED, forwardEvents, registerHandlers } from '@ipc';
import type { Result, Services } from '@services';
import { AppUpdates, releaseFileUrl, updateChannels } from './app-updates';
import type { Installable, Installer } from './app-updates';
import { downloadInstaller } from './installer-file';
import { BackupSchedule, backupChannels, backupFolder } from './backup-schedule';
import { PRODUCT_NAME } from './app-menu';
import { OLD_NAME, moveOldFolder } from './data-folder';
import { DemoDatabase, demoChannels } from './demo/demo-database';
import { setAppMenu } from './menu';
import { SecretsFile, demoSecrets } from './secrets-file';
import type { Cipher } from './secrets-file';
import { SettingsFile } from './settings-file';
import { initLog, log } from '@logger';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

process.env.APP_ROOT = path.join(__dirname, '..');

export const VITE_DEV_SERVER_URL = process.env['VITE_DEV_SERVER_URL'];
export const RENDERER_DIST = path.join(process.env.APP_ROOT, 'dist');
const DEV_RUN_ICON = VITE_DEV_SERVER_URL ? path.join(process.env.APP_ROOT, 'build/icon.png') : undefined;

const E2E_HIDDEN = !app.isPackaged && process.env['E2E_HIDDEN'] === '1';
if (E2E_HIDDEN) app.dock?.hide();

const isGitWorktree = (): boolean =>
  fs.statSync(path.join(process.env.APP_ROOT, '.git'), { throwIfNoEntry: false })?.isFile() ?? false;

function setDevRunDataFolders(): void {
  if (app.isPackaged) return;
  if (app.commandLine.hasSwitch('user-data-dir')) {
    const logsGoAwayWithGivenDataFolder = path.join(app.getPath('userData'), 'logs');
    app.setPath('logs', logsGoAwayWithGivenDataFolder);
  } else if (isGitWorktree()) {
    app.setPath('userData', path.join(process.env.APP_ROOT, '.dev-data'));
    app.setPath('logs', path.join(process.env.APP_ROOT, '.dev-logs'));
  }
}
setDevRunDataFolders();

function moveOldFolders(): string[] {
  const userData = app.getPath('userData');
  const isSystemDataFolder = userData === path.join(app.getPath('appData'), app.getName());
  if (!isSystemDataFolder) return [];
  const moves: [string, string, string][] = [['data', path.join(app.getPath('appData'), OLD_NAME), userData]];
  const macLogsFolderNotCreated = (name: string) => path.join(app.getPath('home'), 'Library', 'Logs', name);
  if (process.platform === 'darwin')
    moves.push(['logs', macLogsFolderNotCreated(OLD_NAME), macLogsFolderNotCreated(app.getName())]);
  return moves.flatMap(([what, from, to]) => {
    const moved = moveOldFolder(from, to);
    if (moved.moved) return [`Moved the ${what} folder ${from} to ${to}`];
    if (moved.reason === 'failed') return [`The ${what} folder ${from} was not moved to ${to}: ${moved.message}`];
    return [];
  });
}
const folderMoveLinesToLog = moveOldFolders();

const ownsDataFolder = app.requestSingleInstanceLock();
if (!ownsDataFolder) app.exit(0);

app.setAboutPanelOptions({ applicationName: PRODUCT_NAME, applicationVersion: app.getVersion() });

let win: BrowserWindow | null;

function isAppPage(url: string): boolean {
  if (VITE_DEV_SERVER_URL) return new URL(url).origin === new URL(VITE_DEV_SERVER_URL).origin;
  return url.split('#')[0] === pathToFileURL(path.join(RENDERER_DIST, 'index.html')).href;
}

function isFromAppPage(event: IpcMainInvokeEvent): boolean {
  const url = event.senderFrame?.url;
  return url !== undefined && isAppPage(url);
}

function quitOnCrashAsStateIsUnknown(what: string, err: unknown): void {
  log.error(what, err);
  dialog.showErrorBox('Unexpected error', err instanceof Error ? err.message : String(err));
  app.quit();
}

process.on('uncaughtException', (err) => quitOnCrashAsStateIsUnknown('Uncaught exception', err));
process.on('unhandledRejection', (reason) => quitOnCrashAsStateIsUnknown('Unhandled rejection', reason));
app.on('render-process-gone', (_event, _webContents, details) => {
  log.error(`Renderer process gone: ${details.reason}, exit code ${details.exitCode}`);
});

const DEFAULT_WINDOW = { width: 1280, height: 800 };
const MIN_WINDOW_FITTING_DIALOG_BUTTONS = { width: 600, height: 400 };

function createWindow() {
  const workArea = screen.getPrimaryDisplay().workAreaSize;
  const showOncePaintedNotAsWhiteWindow = false;
  win = new BrowserWindow({
    width: Math.min(DEFAULT_WINDOW.width, workArea.width),
    height: Math.min(DEFAULT_WINDOW.height, workArea.height),
    minWidth: MIN_WINDOW_FITTING_DIALOG_BUTTONS.width,
    minHeight: MIN_WINDOW_FITTING_DIALOG_BUTTONS.height,
    icon: DEV_RUN_ICON,
    show: showOncePaintedNotAsWhiteWindow,
    ...(process.platform === 'darwin' && {
      titleBarStyle: 'hiddenInset',
      trafficLightPosition: { x: 16, y: 22 },
    }),
    webPreferences: {
      preload: path.join(__dirname, 'preload.mjs'),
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

  win.webContents.on('will-navigate', (event) => {
    if (!isAppPage(event.url)) event.preventDefault();
  });
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));

  if (VITE_DEV_SERVER_URL) {
    void win.loadURL(VITE_DEV_SERVER_URL);
  } else {
    void win.loadFile(path.join(RENDERER_DIST, 'index.html'));
  }
}

app.on('window-all-closed', () => {
  const macAppKeepsRunningWithoutWindows = process.platform === 'darwin';
  if (!macAppKeepsRunningWithoutWindows) {
    app.quit();
    win = null;
  }
});

app.on('activate', () => {
  if (BrowserWindow.getAllWindows().length === 0) {
    createWindow();
  }
});

function showWindowOfFirstInstance(): void {
  if (!win || win.isDestroyed()) {
    if (app.isReady()) createWindow();
    return;
  }
  if (E2E_HIDDEN) return;
  if (win.isMinimized()) win.restore();
  win.show();
  win.focus();
}
app.on('second-instance', showWindowOfFirstInstance);

void app.whenReady().then(async () => {
  if (!ownsDataFolder) return;
  if (DEV_RUN_ICON) app.dock?.setIcon(DEV_RUN_ICON);
  const logsPath = app.getPath('logs');
  initLog(logsPath);
  log.info(
    `${PRODUCT_NAME} ${app.getVersion()} started (${process.platform} ${process.arch}, ${app.isPackaged ? 'packaged' : 'dev'})`,
  );
  for (const line of folderMoveLinesToLog) (line.startsWith('Moved') ? log.info : log.error)(line);
  setOnlineCheck(() => !app.commandLine.hasSwitch('offline') && net.isOnline());
  const userData = app.getPath('userData');
  const migrationsFolder = path.join(app.getAppPath(), 'electron/db/migrations');
  const seedDir = path.join(app.getAppPath(), 'electron/db/seed');
  const settingsPath = path.join(userData, 'settings.json');
  const secrets = new SecretsFile(path.join(userData, 'secrets.json'), systemCipher);
  const servicesOf = (opened: DrizzleDB, secretStore: SecretStore = demoSecrets) =>
    createServices(
      opened,
      new FrankfurterClient(),
      undefined,
      chooseSavePath,
      chooseFolder,
      new YahooClient(),
      () => {
        const snapshot = takeSnapshot(ownPaths);
        log.info(`Snapshot taken: ${snapshot.path}`);
      },
      { clients: { monobank: new MonobankClient(), wise: new WiseClient() }, secrets: secretStore },
    );
  let activeDbPath = path.join(userData, 'data.db');
  let running = false;
  const demo = new DemoDatabase({
    folder: userData,
    migrationsFolder,
    seedDir,
    settings: new SettingsFile(settingsPath, 'demo'),
    services: servicesOf,
    today: () => dayjs().format('YYYY-MM-DD'),
    switchTo: (file) => {
      activeDbPath = file;
      if (running) switchDatabase();
    },
  });
  const ownPaths: DatabasePaths = {
    dbPath: demo.ownPath,
    migrationsFolder,
    snapshotsFolder: path.join(userData, 'snapshots'),
  };
  const openDemoIfLeftOpen = (): void => {
    if (!demo.isOpen()) return;
    const opened = demo.open();
    if (!opened.ok) {
      log.error(`Demo not opened at start: ${opened.issues.map((issue) => issue.message).join('; ')}`);
      demo.openOwn();
    }
  };
  openDemoIfLeftOpen();
  let createdOwnDatabase = false;
  if (!demo.isOpen()) {
    const result = await launchDatabase(ownPaths, (problem) => askLaunch(problem, ownPaths.snapshotsFolder));
    if (!result.ready) {
      log.info('Quit: the database was not updated');
      app.quit();
      return;
    }
    createdOwnDatabase = result.newDatabaseCreated;
    log.info(`Database ${createdOwnDatabase ? 'created' : 'found'} at ${activeDbPath}`);
  } else log.info(`Demo opened at ${activeDbPath}`);
  demo.launched(createdOwnDatabase);
  const send = (channel: string, ...args: unknown[]) => {
    for (const window of BrowserWindow.getAllWindows()) {
      if (!window.isDestroyed() && !window.webContents.isDestroyed()) window.webContents.send(channel, ...args);
    }
  };
  const schedule = new BackupSchedule({
    settings: new SettingsFile(settingsPath, 'backups'),
    create: (destPath) => createBackup(ownPaths.dbPath, destPath),
    version: app.getVersion(),
    now: () => new Date(),
    files: backupFolder,
  });
  schedule.onFailed((message) => send(BACKUP_FAILED, message));
  const backups = backupChannels(schedule, chooseFolder);
  const mcpSettings = new McpSettings(new SettingsFile(settingsPath, 'mcp'));
  const mcpSocketPath = socketPathFor(userData);
  const mcpIpc = mcpChannels(
    mcpSettings,
    { command: process.execPath, proxy: proxyPathOutsideAsar(), socket: mcpSocketPath },
    claudeDesktopConfigFile(process.platform, app.getPath('home'), app.getPath('appData')),
  );
  const appUpdates = newAppUpdates(settingsPath);
  appUpdates.onChanged((state) => send(UPDATE_CHANGED, state));
  const updates = updateChannels(appUpdates, (url) => void shell.openExternal(url));
  const screenshotsShowOwnDataOpen = app.commandLine.hasSwitch('screenshots');
  const demoIpc = screenshotsShowOwnDataOpen
    ? { ...demoChannels(demo, () => generateAndOpen()), state: () => ({ open: false, welcome: false }) }
    : demoChannels(demo, () => generateAndOpen());
  const reloadWindows = () => {
    for (const window of BrowserWindow.getAllWindows()) {
      if (!window.isDestroyed() && !window.webContents.isDestroyed()) window.webContents.reload();
    }
  };
  let db = openDb(activeDbPath);
  let mcpSocket: McpSocket | null = null;
  app.on('will-quit', () => {
    void mcpSocket?.close();
    db.close();
  });
  let channels: string[] = [];
  let openServices: Services | null = null;
  const toMenuResult = (result: Result<void>) =>
    result.ok ? { ok: true as const } : { ok: false as const, message: result.issues.map((i) => i.message).join('\n') };

  let generating = false;
  let showMenu = (): void => {};
  const generateAndOpen = async (): Promise<Result<void>> => {
    if (demo.willGenerate()) {
      generating = true;
      showMenu();
      send(DEMO_GENERATING, true);
      await generatingNoticePaintedBeforeMainBlocks();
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

  const start = (createdNew: boolean): void => {
    const services = servicesOf(db, demo.isOpen() ? demoSecrets : secrets);
    openServices = services;
    if (createdNew) loadSeeds(services, seedDir);
    else log.info('Seeds skipped: database already existed');
    schedule.pause(demo.isOpen());
    channels = registerHandlers(
      ipcMain.handle.bind(ipcMain),
      services,
      isFromAppPage,
      backups,
      demoIpc,
      updates,
      mcpIpc,
    );
    forwardEvents(services, send);
    showMenu = () =>
      setAppMenu(logsPath, {
        dataTransfer: services.dataTransfer,
        demo: {
          open: demo.isOpen(),
          generating,
          openDemo: async () => toMenuResult(await generateAndOpen()),
          openOwn: () => demo.openOwn(),
          remove: () => toMenuResult(demo.remove()),
        },
        backup: {
          snapshotsFolder: ownPaths.snapshotsFolder,
          backupName: () => `home-capital-${dayjs().format('YYYY-MM-DD')}-${app.getVersion()}.db`,
          create: (destPath) => createBackup(ownPaths.dbPath, destPath),
          restore: (file) => {
            let closedForSwap = false;
            try {
              return restoreBackup(file, ownPaths, () => {
                stopServices(services);
                db.close();
                closedForSwap = true;
              });
            } catch (err) {
              if (closedForSwap) reopen();
              throw err;
            }
          },
          reopen,
        },
        onDataChanged: reloadWindows,
      });
    showMenu();
    startServices(services).catch((err: unknown) => log.error(`Start sync failed: ${String(err)}`));
  };

  const reopen = (): void => {
    for (const channel of channels) ipcMain.removeHandler(channel);
    db = openDb(activeDbPath);
    start(false);
    reloadWindows();
  };

  const switchDatabase = (): void => {
    if (openServices) stopServices(openServices);
    db.close();
    reopen();
  };

  start(createdOwnDatabase);
  running = true;
  const mcpTools = new McpTools({
    services: () => {
      if (!openServices) throw new Error('HomeCapital is still opening its data');
      return openServices;
    },
    db: () => db,
    settings: mcpSettings,
    demoOpen: () => demo.isOpen(),
    version: app.getVersion(),
    now: () => new Date(),
    onWritten: reloadWindows,
  });
  McpSocket.listen(mcpSocketPath, async (name, args) => {
    const answer = await mcpTools.call(name, args);
    log.info(`mcp:${name} -> ${answer.ok ? 'ok' : `refused: ${answer.message}`}`);
    return answer;
  })
    .then((socket) => {
      mcpSocket = socket;
      log.info(`Claude MCP listens at ${mcpSocketPath}`);
    })
    .catch((err: unknown) => log.error(`Claude MCP does not listen at ${mcpSocketPath}`, err));
  createWindow();
  const checkOncePageCanShowFailureToast = () => checkBackup(schedule);
  win?.webContents.once('did-finish-load', checkOncePageCanShowFailureToast);
  setInterval(() => checkBackup(schedule), BACKUP_CHECK_MS);
  win?.webContents.once('did-finish-load', () => appUpdates.tick());
  setInterval(() => appUpdates.tick(), UPDATE_CHECK_MS);
});

const storesPlainTextOnLinux = (): boolean =>
  process.platform === 'linux' && safeStorage.getSelectedStorageBackend() === 'basic_text';

const systemCipher: Cipher = {
  available: () => safeStorage.isEncryptionAvailable() && !storesPlainTextOnLinux(),
  encrypt: (text) => safeStorage.encryptString(text),
  decrypt: (encrypted) => safeStorage.decryptString(encrypted),
};

function proxyPathOutsideAsar(): string {
  const besideMain = path.join(__dirname, 'mcp-proxy.mjs');
  return besideMain.replace(`app.asar${path.sep}`, `app.asar.unpacked${path.sep}`);
}

const MAX_PAINT_WAIT_MS = 1000;

async function generatingNoticePaintedBeforeMainBlocks(): Promise<void> {
  const resolveAfterNextPaint =
    'new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve(true))))';
  await Promise.all(
    BrowserWindow.getAllWindows()
      .filter((window) => !window.isDestroyed() && !window.webContents.isDestroyed())
      .map((window) =>
        Promise.race([
          window.webContents.executeJavaScript(resolveAfterNextPaint).catch(() => undefined),
          new Promise((resolve) => setTimeout(resolve, MAX_PAINT_WAIT_MS)),
        ]),
      ),
  );
}

const BACKUP_CHECK_MS = 60 * 60 * 1000;
const UPDATE_CHECK_MS = 60 * 60 * 1000;

function installable(): Installable {
  if (!app.isPackaged) return 'not-packaged';
  return 'yes';
}

const macInstaller = (folder: string): Installer => ({
  download: ({ version, url, sha512 }, onProgress) =>
    downloadInstaller({ url: releaseFileUrl(version, url), sha512, folder, onProgress }),
  open: async (file) => (await shell.openPath(file)) || null,
  quit: () => app.quit(),
});

function newAppUpdates(settingsPath: string): AppUpdates {
  const { autoUpdater } = electronUpdater;
  const unsignedMacInstallsByItsDmg = process.platform === 'darwin';
  autoUpdater.autoDownload = !unsignedMacInstallsByItsDmg;
  autoUpdater.autoInstallOnAppQuit = !unsignedMacInstallsByItsDmg;
  autoUpdater.logger = log;
  return new AppUpdates({
    updater: autoUpdater,
    installer: unsignedMacInstallsByItsDmg ? macInstaller(path.join(path.dirname(settingsPath), 'updates')) : undefined,
    settings: new SettingsFile(settingsPath, 'updates'),
    version: app.getVersion(),
    installable: installable(),
    clock: () => new Date(),
  });
}

function checkBackup(schedule: BackupSchedule): void {
  try {
    schedule.tick();
  } catch (err) {
    log.error('Scheduled backup check failed', err);
  }
}

async function chooseSavePath(defaultName: string): Promise<string | null> {
  const extension = path.extname(defaultName).slice(1).toLowerCase();
  const filters = extension ? [{ name: extension.toUpperCase(), extensions: [extension] }] : [];
  const options = { defaultPath: defaultName, filters };
  const { canceled, filePath } = win ? await dialog.showSaveDialog(win, options) : await dialog.showSaveDialog(options);
  return canceled || !filePath ? null : filePath;
}

async function chooseFolder(): Promise<string | null> {
  const options = { properties: ['openDirectory' as const, 'createDirectory' as const] };
  const { canceled, filePaths } = win
    ? await dialog.showOpenDialog(win, options)
    : await dialog.showOpenDialog(options);
  return canceled || filePaths.length === 0 ? null : filePaths[0];
}

const SNAPSHOT_TIME = 'DD.MM.YYYY HH:mm';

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
