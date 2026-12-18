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

/** The file of the demo, next to `data.db` in the folder of the app. */
export const DEMO_FILE = 'demo.db';
/** The file of the own database. */
export const OWN_FILE = 'data.db';

/** What the demo works with: the folder of the app, the migrations and seeds, its setting, and the switch. */
export type DemoDatabaseOptions = {
  /** The folder of the app, with `data.db` and `demo.db`. */
  folder: string;
  migrationsFolder: string;
  seedDir: string;
  /** The section `demo` of `settings.json`: `{ open: boolean }`. */
  settings: SettingsFile;
  /** The services of a database, as the app builds them: the demo is generated through them. */
  services: (db: DrizzleDB) => Services;
  /** Today, `YYYY-MM-DD`: the demo runs to the day before it. */
  today: () => string;
  /** Puts the app on the database file: new services, handlers, and pages, as a restore does. */
  switchTo: (dbPath: string) => void;
};

/** The demo database: opened, left, and removed in place of the own database, which it never writes. */
export class DemoDatabase {
  /** Whether the welcome question waits for an answer: only on the launch that created the own database. */
  private welcoming = false;

  constructor(private readonly options: DemoDatabaseOptions) {}

  /**
   * Tells the demo how the app started: the launch that created the own database asks once whether to open the demo.
   * @param newDatabase - whether this launch created the own database, as it loads its seeds.
   */
  launched(newDatabase: boolean): void {
    this.welcoming = newDatabase && !this.isOpen();
  }

  /** Whether the welcome question shows: offered by `launched` and not answered, with the own database open. */
  welcome(): boolean {
    return this.welcoming && !this.isOpen();
  }

  /** The welcome question was answered: it never shows again. */
  dismissWelcome(): void {
    this.welcoming = false;
  }

  /** The file of the demo. */
  get demoPath(): string {
    return path.join(this.options.folder, DEMO_FILE);
  }

  /** The file of the own database. */
  get ownPath(): string {
    return path.join(this.options.folder, OWN_FILE);
  }

  /** Whether the app is on the demo: as it was when it closed, at a start. */
  isOpen(): boolean {
    const section = this.options.settings.read() as { open?: unknown } | undefined;
    return section?.open === true;
  }

  /** The database the app works on: the demo while it is open, the own database otherwise. */
  path(): string {
    return this.isOpen() ? this.demoPath : this.ownPath;
  }

  /**
   * Whether `open` generates the demo: there is no `demo.db`, or one this version cannot open. Read before `open`, so
   * the app can say it is generating first.
   */
  willGenerate(): boolean {
    return !fs.existsSync(this.demoPath) || !checkBackup(this.demoPath, this.options.migrationsFolder).ok;
  }

  /**
   * Puts the app on the demo. Without `demo.db` it is generated first; one that cannot be opened, damaged or failing
   * its migrations, is deleted and generated again; one that opens is taken as it is.
   * @returns nothing, or why the demo could not be made: the app stays where it was.
   */
  open(): Result<void> {
    this.welcoming = false;
    const ready = this.ready();
    if (!ready.ok) return ready;
    this.options.settings.write({ open: true });
    // Every switch is logged here, whatever asked for it: the File menu, the bar, the welcome question, or the start.
    log.info(`Switched to the demo: ${this.demoPath}`);
    this.options.switchTo(this.demoPath);
    return { ok: true, data: undefined };
  }

  /** Puts the app on the own database; `demo.db` stays as it is. */
  openOwn(): void {
    this.options.settings.write({ open: false });
    log.info(`Switched to the own data: ${this.ownPath}`);
    this.options.switchTo(this.ownPath);
  }

  /**
   * Puts the app on the own database and deletes the demo.
   * @returns nothing, or why the file could not be deleted.
   */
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

  /** Brings `demo.db` to the running version, or makes it again when it cannot be. */
  private ready(): Result<void> {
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
      // The connection that generates the demo does not wait for the disk after each write: a demo a crash leaves
      // damaged is deleted and generated again at the next Open Demo.
      db.$client.pragma('journal_mode = MEMORY');
      db.$client.pragma('synchronous = OFF');
      const services = this.options.services(db);
      try {
        const seeding = Date.now();
        loadSeeds(services, this.options.seedDir);
        log.info(`Demo seeds loaded in ${Date.now() - seeding} ms`);
        generateDemo(services, this.options.today());
      } finally {
        // The buys of the demo start downloads of their prices on these services: they end without touching the
        // connection once it is closed. The app downloads what the demo lacks on services of its own.
        stopServices(services);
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
      // A demo of an older version is migrated as the own database is; its copy of before stays out of the snapshots
      // of the own database.
      snapshotsFolder: path.join(this.options.folder, 'demo-snapshots'),
    };
  }

  /** Deletes the demo with the files SQLite keeps beside it and the snapshots of its migrations. */
  private deleteFiles(): void {
    for (const file of [this.demoPath, `${this.demoPath}-wal`, `${this.demoPath}-shm`, `${this.demoPath}-journal`])
      fs.rmSync(file, { force: true });
    fs.rmSync(this.paths().snapshotsFolder, { recursive: true, force: true });
  }
}

/**
 * The channels of the demo for the renderer: the demo bar asks whether it is open, and leaves or removes it; the
 * welcome question opens it or is answered.
 * @param demo - the demo database of the app.
 * @param open - opens the demo as File → Open Demo does; `demo.open` when not given.
 * @returns the channels `demo:*`.
 */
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
