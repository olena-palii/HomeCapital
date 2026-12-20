import fs from 'node:fs';
import path from 'node:path';
import { checkBackup, openDb, runMigrations } from '@db';
import type { DrizzleDB } from '@db';
import { loadSeeds } from '@db/seed';
import { stopServices } from '@services';
import type { Result, Services } from '@services';
import type { DemoChannels } from '@ipc/contract';
import { log } from '@logger';
import type { SettingsFile } from '../settings-file';
import { generateDemo } from './generate';

export const DEMO_FILE = 'demo.db';
export const OWN_FILE = 'data.db';

const SNAPSHOTS_APART_FROM_OWN_DATABASE = 'demo-snapshots';
const SQLITE_SIDE_FILES = ['-wal', '-shm', '-journal'];

function skipDiskWaitsAsCrashDamagedDemoIsGeneratedAgain(db: DrizzleDB): void {
  db.$client.pragma('journal_mode = MEMORY');
  db.$client.pragma('synchronous = OFF');
}

const stopDownloadsOfBuysThatEndOnceConnectionCloses = stopServices;

type DemoSettings = { open?: unknown } | undefined;

export type DemoDatabaseOptions = {
  folder: string;
  migrationsFolder: string;
  seedDir: string;
  settings: SettingsFile;
  services: (db: DrizzleDB) => Services;
  today: () => string;
  switchTo: (dbPath: string) => void;
};

export class DemoDatabase {
  private welcomePending = false;

  constructor(private readonly options: DemoDatabaseOptions) {}

  launched(createdOwnDatabase: boolean): void {
    this.welcomePending = createdOwnDatabase && !this.isOpen();
  }

  welcome(): boolean {
    return this.welcomePending && !this.isOpen();
  }

  dismissWelcome(): void {
    this.welcomePending = false;
  }

  get demoPath(): string {
    return path.join(this.options.folder, DEMO_FILE);
  }

  get ownPath(): string {
    return path.join(this.options.folder, OWN_FILE);
  }

  isOpen(): boolean {
    const section = this.options.settings.read() as DemoSettings;
    return section?.open === true;
  }

  path(): string {
    return this.isOpen() ? this.demoPath : this.ownPath;
  }

  willGenerate(): boolean {
    return !fs.existsSync(this.demoPath) || !checkBackup(this.demoPath, this.options.migrationsFolder).ok;
  }

  open(): Result<void> {
    this.welcomePending = false;
    const ready = this.migrateOrRegenerate();
    if (!ready.ok) return ready;
    this.options.settings.write({ open: true });
    log.info(`Switched to the demo: ${this.demoPath}`);
    this.options.switchTo(this.demoPath);
    return { ok: true, data: undefined };
  }

  openOwn(): void {
    this.options.settings.write({ open: false });
    log.info(`Switched to the own data: ${this.ownPath}`);
    this.options.switchTo(this.ownPath);
  }

  remove(): Result<void> {
    this.openOwn();
    try {
      this.deleteFiles();
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      log.error(`Demo not removed: ${message}`);
      return { ok: false, issues: [{ message: `The demo was not removed: ${message}` }] };
    }
    log.info('Demo removed');
    return { ok: true, data: undefined };
  }

  private migrateOrRegenerate(): Result<void> {
    const paths = this.paths();
    if (fs.existsSync(this.demoPath)) {
      const migrated = runMigrations(paths);
      if (migrated.success) return { ok: true, data: undefined };
      log.warn(`Demo cannot be opened, generated again: ${migrated.message}`);
      this.deleteFiles();
    }
    try {
      const migrated = runMigrations(paths);
      if (!migrated.success) throw new Error(migrated.message);
      const db = openDb(this.demoPath);
      skipDiskWaitsAsCrashDamagedDemoIsGeneratedAgain(db);
      const services = this.options.services(db);
      try {
        const seeding = Date.now();
        loadSeeds(services, this.options.seedDir);
        log.info(`Demo seeds loaded in ${Date.now() - seeding} ms`);
        generateDemo(services, this.options.today());
      } finally {
        stopDownloadsOfBuysThatEndOnceConnectionCloses(services);
        db.close();
      }
      return { ok: true, data: undefined };
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      log.error('Demo not generated', err);
      this.deleteFiles();
      return { ok: false, issues: [{ message: `The demo was not generated: ${message}` }] };
    }
  }

  private paths() {
    return {
      dbPath: this.demoPath,
      migrationsFolder: this.options.migrationsFolder,
      snapshotsFolder: path.join(this.options.folder, SNAPSHOTS_APART_FROM_OWN_DATABASE),
    };
  }

  private deleteFiles(): void {
    for (const file of [this.demoPath, ...SQLITE_SIDE_FILES.map((suffix) => `${this.demoPath}${suffix}`)])
      fs.rmSync(file, { force: true });
    fs.rmSync(this.paths().snapshotsFolder, { recursive: true, force: true });
  }
}

export function demoChannels(
  demo: DemoDatabase,
  open: () => Promise<Result<void>> = () => Promise.resolve(demo.open()),
): DemoChannels {
  return {
    state: () => ({ open: demo.isOpen(), welcome: demo.welcome() }),
    open,
    openOwn: () => demo.openOwn(),
    remove: () => demo.remove(),
    dismissWelcome: () => demo.dismissWelcome(),
  };
}
