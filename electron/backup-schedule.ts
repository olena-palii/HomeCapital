import fs from 'node:fs';
import path from 'node:path';
import dayjs from 'dayjs';
import type { Result } from '@services';
import { log } from '@logger';
import type { BackupChannels, BackupScheduleSettings, BackupScheduleState } from '@ipc/contract';
import type { SettingsFile } from './settings-file';

/** The files of the folder of the backups. */
export type BackupFolder = {
  /** Why a backup cannot be written into the folder, or `null` when it can. */
  check(folder: string): string | null;
  /** The names of the files of the folder. */
  list(folder: string): string[];
  /** Deletes a file of the folder. */
  remove(folder: string, name: string): void;
};

/** The files of a folder on the disk. */
export const backupFolder: BackupFolder = {
  check: (folder) => {
    if (!fs.statSync(folder, { throwIfNoEntry: false })?.isDirectory()) return 'folder not found';
    try {
      fs.accessSync(folder, fs.constants.W_OK);
      return null;
    } catch {
      return 'no access to the folder';
    }
  },
  list: (folder) => fs.readdirSync(folder),
  remove: (folder, name) => fs.rmSync(path.join(folder, name)),
};

/**
 * The name of a scheduled backup: `home-capital-auto-*.db`, or `grand-capital-auto-*.db` of the name before 1.0.0, which
 * still counts in Keep. Only such a file is ever deleted.
 */
const SCHEDULED = /^(home|grand)-capital-auto-.*\.db$/;

/** The time a scheduled backup was made at, as its name holds it, whatever the name of the app it has. */
const madeAt = (name: string) => name.replace(/^(home|grand)-capital-auto-/, '');

/** What a schedule works with: its settings, the backup of the database, and the clock. */
export type BackupScheduleOptions = {
  settings: SettingsFile;
  /** Writes a backup of the database to the path, as Create Backup does. */
  create: (destPath: string) => void;
  /** The version of the app, the end of the name of a backup. */
  version: string;
  now: () => Date;
  files: BackupFolder;
};

const NO_FOLDER = 'Choose a folder first';
const KEEP_RANGE = 'Keep must be a whole number from 1 to 100';

/** A refusal with one message. */
const refused = (message: string, field?: string): Result<never> => ({
  ok: false,
  issues: [field ? { field, message } : { message }],
});

const DEFAULTS: BackupScheduleState = {
  enabled: false,
  folder: null,
  frequency: 'daily',
  keep: 3,
  last_backup: null,
  last_attempt: null,
};

/** The scheduled backups of the database into a folder the user picks. */
export class BackupSchedule {
  private readonly failedListeners: ((message: string) => void)[] = [];
  /** While the demo is open no backup is made: a backup of the demo is no backup of the data of the user. */
  private paused = false;

  constructor(private readonly options: BackupScheduleOptions) {}

  /**
   * @param listener - told the reason of each failed attempt.
   */
  onFailed(listener: (message: string) => void): void {
    this.failedListeners.push(listener);
  }

  /** @returns the settings with the last backup and the last attempt. */
  state(): BackupScheduleState {
    return { ...DEFAULTS, ...(this.options.settings.read() as Partial<BackupScheduleState> | undefined) };
  }

  /**
   * Changes the settings.
   * @param patch - the settings that change.
   * @returns the new state.
   */
  update(patch: Partial<BackupScheduleSettings>): Result<BackupScheduleState> {
    const before = this.state();
    // Only the settings change: the last backup and the last attempt are written by the backups alone.
    const { enabled, folder, frequency, keep } = { ...before, ...patch };
    const next = { ...before, enabled, folder, frequency, keep };
    if (next.enabled && next.folder === null) return refused(NO_FOLDER);
    if (!Number.isInteger(next.keep) || next.keep < 1 || next.keep > 100) return refused(KEEP_RANGE, 'keep');
    const saved = this.save(next);
    return next.enabled && !before.enabled ? this.runNow() : { ok: true, data: saved };
  }

  /**
   * Pauses the backups or lets them go on: while paused, `tick` and `runNow` make none and change nothing.
   * @param paused - true while the demo is open.
   */
  pause(paused: boolean): void {
    this.paused = paused;
  }

  /** Makes a scheduled backup at once; while paused, nothing. */
  runNow(): Result<BackupScheduleState> {
    const state = this.state();
    if (this.paused) return { ok: true, data: state };
    if (state.folder === null) return refused(NO_FOLDER);
    const now = this.options.now();
    const at = now.toISOString();
    const failure = this.backUp(path.join(state.folder, this.fileName(now)), state.keep);
    if (failure !== null) {
      const saved = this.save({ ...state, last_attempt: { at, ok: false, message: failure } });
      log.warn(`Scheduled backup failed: ${failure}`);
      for (const listener of this.failedListeners) listener(failure);
      return { ok: true, data: saved };
    }
    return {
      ok: true,
      data: this.save({ ...state, last_backup: at, last_attempt: { at, ok: true, message: null } }),
    };
  }

  /**
   * Writes a backup, then deletes the scheduled backups of its folder beyond `keep`; a failure deletes nothing, and a
   * file of the same name is never replaced.
   * @param file - the backup, in the chosen folder.
   * @returns why it failed, or `null`.
   */
  private backUp(file: string, keep: number): string | null {
    const folder = path.dirname(file);
    const { files } = this.options;
    const refusal = files.check(folder);
    if (refusal !== null) return refusal;
    // A backup never replaces a file: the one there may be the only copy of other data.
    const name = path.basename(file);
    if (files.list(folder).includes(name)) return `a file named ${name} is already in the folder`;
    try {
      this.options.create(file);
    } catch (err) {
      return err instanceof Error ? err.message : String(err);
    }
    log.info(`Scheduled backup created at ${file}`);
    this.deleteBeyondKeep(folder, keep);
    return null;
  }

  /** Makes the backup when it is due: a day (Daily) or seven days (Weekly) after the last one, or when none was made. */
  tick(): void {
    if (!this.paused && this.isDue(this.state())) this.runNow();
  }

  private isDue({ enabled, folder, frequency, last_backup }: BackupScheduleState): boolean {
    if (!enabled || folder === null) return false;
    if (last_backup === null) return true;
    const next = dayjs(last_backup).add(frequency === 'weekly' ? 7 : 1, 'day');
    return !dayjs(this.options.now()).isBefore(next);
  }

  /** Deletes the scheduled backups of the folder beyond `keep`, oldest first by the time in their name. */
  private deleteBeyondKeep(folder: string, keep: number): void {
    const { files } = this.options;
    const scheduled = files
      .list(folder)
      .filter((name) => SCHEDULED.test(name))
      .sort((a, b) => madeAt(a).localeCompare(madeAt(b)));
    for (const name of scheduled.slice(0, Math.max(0, scheduled.length - keep))) {
      try {
        files.remove(folder, name);
      } catch (err) {
        // The backup is made; the older one stays until the next backup deletes it.
        log.warn(`Scheduled backup ${name} not deleted: ${err instanceof Error ? err.message : String(err)}`);
      }
    }
  }

  /** `home-capital-auto-2026-12-16-091234-1.0.0.db`: the name of a scheduled backup made at the time. */
  private fileName(at: Date): string {
    return `home-capital-auto-${dayjs(at).format('YYYY-MM-DD-HHmmss')}-${this.options.version}.db`;
  }

  private save(state: BackupScheduleState): BackupScheduleState {
    this.options.settings.write(state);
    return state;
  }
}

/**
 * The channels of the scheduled backups for the renderer.
 * @param schedule - the schedule of the app.
 * @param chooseFolder - asks for a folder with the system folder dialog; `null` when the user cancels.
 * @returns the channels `backups:*`.
 */
export function backupChannels(schedule: BackupSchedule, chooseFolder: () => Promise<string | null>): BackupChannels {
  return {
    state: () => schedule.state(),
    update: (patch) => schedule.update(patch),
    chooseFolder: async () => {
      const folder = await chooseFolder();
      return folder === null ? { ok: true, data: schedule.state() } : schedule.update({ folder });
    },
    runNow: () => schedule.runNow(),
  };
}
