import { log } from '@logger';
import type { UpdateChannels, UpdateState, UpdateStatus } from '@ipc/contract';
import type { SettingsFile } from './settings-file';

type Found = { version: string; files?: readonly { url: string; sha512: string }[] };

export type InstallerFile = { version: string; url: string; sha512: string };

export type Installer = {
  download(file: InstallerFile, onProgress: (percent: number) => void): Promise<string>;
  open(file: string): Promise<string | null>;
  quit(): void;
};

export type Updater = {
  checkForUpdates(): Promise<unknown>;
  quitAndInstall(): void;
  on(event: 'checking-for-update', listener: () => void): unknown;
  on(event: 'update-not-available', listener: () => void): unknown;
  on(event: 'update-available', listener: (info: Found) => void): unknown;
  on(event: 'download-progress', listener: (progress: { percent: number }) => void): unknown;
  on(event: 'update-downloaded', listener: (info: Found) => void): unknown;
  on(event: 'error', listener: (error: Error) => void): unknown;
};

export type Installable = 'yes' | 'not-packaged';

export type AppUpdatesOptions = {
  updater: Updater;
  installer?: Installer;
  settings: SettingsFile;
  version: string;
  installable: Installable;
  clock: () => Date;
};

const OFFLINE = /ERR_INTERNET_DISCONNECTED|ERR_NETWORK_CHANGED/;
const NO_ANSWER = /ERR_NAME_NOT_RESOLVED|ERR_CONNECTION_|ERR_TIMED_OUT|ETIMEDOUT|ENOTFOUND|ECONNREFUSED|ECONNRESET/;

const reasonOf = (error: Error): string => {
  if (OFFLINE.test(error.message)) return 'offline';
  if (NO_ANSWER.test(error.message)) return 'GitHub did not answer';
  return error.message.split('\n')[0];
};

const NO_CHECK: readonly UpdateStatus[] = ['not-packaged', 'checking', 'downloading', 'ready'];

const DAY_MS = 24 * 60 * 60 * 1000;

const toldByTheErrorEvent = (): void => {};

const storedAutomatic = (settings: SettingsFile): boolean => {
  const stored = settings.read() as { automatic?: unknown } | undefined;
  return typeof stored?.automatic === 'boolean' ? stored.automatic : true;
};

export class AppUpdates {
  private current: UpdateState;
  private lastAnswered: Date | null = null;
  private installerFile: string | null = null;
  private readonly listeners: ((state: UpdateState) => void)[] = [];

  constructor(private readonly options: AppUpdatesOptions) {
    this.current = {
      version: options.version,
      automatic: storedAutomatic(options.settings),
      status: options.installable === 'yes' ? 'idle' : options.installable,
      available: null,
      percent: null,
      failure: null,
      installs: options.installer ? 'installer' : 'restart',
    };
    const { updater, installer } = options;
    updater.on('checking-for-update', () => this.change({ status: 'checking', failure: null }));
    updater.on('update-not-available', () => {
      this.lastAnswered = options.clock();
      this.change({ status: 'latest' });
    });
    updater.on('update-available', (found) => {
      this.change({ status: 'downloading', available: found.version });
      if (installer) this.downloadInstaller(installer, found);
    });
    updater.on('download-progress', ({ percent }) => this.change({ percent: Math.floor(percent) }));
    updater.on('update-downloaded', ({ version }) =>
      this.change({ status: 'ready', available: version, percent: null }),
    );
    updater.on('error', (error) => this.fail(error));
  }

  onChanged(listener: (state: UpdateState) => void): void {
    this.listeners.push(listener);
  }

  state(): UpdateState {
    return this.current;
  }

  tick(): void {
    if (!this.current.automatic) return;
    const answeredWithinADay =
      this.lastAnswered !== null && this.options.clock().getTime() - this.lastAnswered.getTime() < DAY_MS;
    if (answeredWithinADay) return;
    this.startCheck();
  }

  check(): UpdateState {
    this.startCheck();
    return this.current;
  }

  setAutomatic(on: boolean): UpdateState {
    const turnedOn = on && !this.current.automatic;
    this.options.settings.write({ automatic: on });
    this.change({ automatic: on });
    if (turnedOn) this.startCheck();
    return this.current;
  }

  install(): void {
    if (this.current.status !== 'ready') return;
    const { installer, updater } = this.options;
    if (!installer) return updater.quitAndInstall();
    if (this.installerFile === null) return;
    void installer.open(this.installerFile).then((failure) => {
      if (failure) this.fail(new Error(`the installer did not open: ${failure}`));
      else installer.quit();
    });
  }

  private downloadInstaller(installer: Installer, { version, files = [] }: Found): void {
    const dmg = files.find(({ url }) => url.endsWith('.dmg'));
    if (!dmg) return this.fail(new Error('the release has no installer for macOS'));
    installer
      .download({ version, url: dmg.url, sha512: dmg.sha512 }, (percent) => this.change({ percent }))
      .then((file) => {
        this.installerFile = file;
        this.change({ status: 'ready', percent: null });
      })
      .catch((error: unknown) => this.fail(error instanceof Error ? error : new Error(String(error))));
  }

  private fail(error: Error): void {
    log.warn(`App update failed: ${error.stack ?? error.message}`);
    this.change({ status: 'failed', failure: reasonOf(error), percent: null });
  }

  private startCheck(): void {
    if (NO_CHECK.includes(this.current.status)) return;
    this.options.updater.checkForUpdates().catch(toldByTheErrorEvent);
  }

  private change(patch: Partial<UpdateState>): void {
    this.current = { ...this.current, ...patch };
    for (const listener of this.listeners) listener(this.current);
  }
}

const RELEASES = 'https://github.com/olena-palii/HomeCapital/releases';

export const releaseFileUrl = (version: string, name: string): string => `${RELEASES}/download/v${version}/${name}`;

export function updateChannels(updates: AppUpdates, openExternal: (url: string) => void): UpdateChannels {
  return {
    state: () => updates.state(),
    check: () => updates.check(),
    setAutomatic: (on) => updates.setAutomatic(on),
    install: () => updates.install(),
    openReleaseNotes: () => {
      const { available } = updates.state();
      openExternal(available === null ? RELEASES : `${RELEASES}/tag/v${available}`);
    },
  };
}
