import fs from 'node:fs';
import path from 'node:path';
import dayjs from 'dayjs';
import type { Result } from '@services';
import { log } from '@logger';
import type { BackupChannels, BackupScheduleSettings, BackupScheduleState } from '@ipc/contract';
import type { SettingsFile } from './settings-file';

export type BackupFolder = {
  check(folder: string): string | null;
  list(folder: string): string[];
  remove(folder: string, name: string): void;
};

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

const SCHEDULED_PREFIX_OF_NEW_OR_PRE_1_0_NAME = /^(home|grand)-capital-auto-/;
const SCHEDULED_BACKUP_THE_ONLY_KIND_EVER_DELETED = /^(home|grand)-capital-auto-.*\.db$/;

const madeAt = (name: string) => name.replace(SCHEDULED_PREFIX_OF_NEW_OR_PRE_1_0_NAME, '');

export type BackupScheduleOptions = {
  settings: SettingsFile;
  create: (destPath: string) => void;
  version: string;
  now: () => Date;
  files: BackupFolder;
};

const KEEP_MIN = 1;
const KEEP_MAX = 100;
const NO_FOLDER = 'Choose a folder first';
const KEEP_RANGE = `Keep must be a whole number from ${KEEP_MIN} to ${KEEP_MAX}`;

const refused = (message: string, field?: string): Result<never> => ({
  ok: false,
  issues: [field ? { field, message } : { message }],
});

const withPatchedSettingsOnly = (
  before: BackupScheduleState,
  patch: Partial<BackupScheduleSettings>,
): BackupScheduleState => {
  const { enabled, folder, frequency, keep } = { ...before, ...patch };
  return { ...before, enabled, folder, frequency, keep };
};

const DEFAULTS: BackupScheduleState = {
  enabled: false,
  folder: null,
  frequency: 'daily',
  keep: 3,
  last_backup: null,
  last_attempt: null,
};

export class BackupSchedule {
  private readonly failedListeners: ((message: string) => void)[] = [];
  private pausedWhileDemoIsOpen = false;

  constructor(private readonly options: BackupScheduleOptions) {}

  onFailed(listener: (message: string) => void): void {
    this.failedListeners.push(listener);
  }

  state(): BackupScheduleState {
    return { ...DEFAULTS, ...(this.options.settings.read() as Partial<BackupScheduleState> | undefined) };
  }

  update(patch: Partial<BackupScheduleSettings>): Result<BackupScheduleState> {
    const before = this.state();
    const next = withPatchedSettingsOnly(before, patch);
    if (next.enabled && next.folder === null) return refused(NO_FOLDER);
    if (!Number.isInteger(next.keep) || next.keep < KEEP_MIN || next.keep > KEEP_MAX)
      return refused(KEEP_RANGE, 'keep');
    const saved = this.save(next);
    return next.enabled && !before.enabled ? this.runNow() : { ok: true, data: saved };
  }

  pause(paused: boolean): void {
    this.pausedWhileDemoIsOpen = paused;
  }

  runNow(): Result<BackupScheduleState> {
    const state = this.state();
    if (this.pausedWhileDemoIsOpen) return { ok: true, data: state };
    if (state.folder === null) return refused(NO_FOLDER);
    const now = this.options.now();
    const at = now.toISOString();
    const failure = this.backUpOrWhyNot(path.join(state.folder, this.fileName(now)), state.keep);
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

  private backUpOrWhyNot(file: string, keep: number): string | null {
    const folder = path.dirname(file);
    const { files } = this.options;
    const refusal = files.check(folder);
    if (refusal !== null) return refusal;
    const name = path.basename(file);
    const neverReplaceAFileThatMayBeTheOnlyCopy = files.list(folder).includes(name);
    if (neverReplaceAFileThatMayBeTheOnlyCopy) return `a file named ${name} is already in the folder`;
    try {
      this.options.create(file);
    } catch (err) {
      return err instanceof Error ? err.message : String(err);
    }
    log.info(`Scheduled backup created at ${file}`);
    this.deleteBeyondKeep(folder, keep);
    return null;
  }

  tick(): void {
    if (!this.pausedWhileDemoIsOpen && this.isDue(this.state())) this.runNow();
  }

  private isDue({ enabled, folder, frequency, last_backup }: BackupScheduleState): boolean {
    if (!enabled || folder === null) return false;
    if (last_backup === null) return true;
    const next = dayjs(last_backup).add(frequency === 'weekly' ? 7 : 1, 'day');
    return !dayjs(this.options.now()).isBefore(next);
  }

  private deleteBeyondKeep(folder: string, keep: number): void {
    const { files } = this.options;
    const scheduled = files
      .list(folder)
      .filter((name) => SCHEDULED_BACKUP_THE_ONLY_KIND_EVER_DELETED.test(name))
      .sort((a, b) => madeAt(a).localeCompare(madeAt(b)));
    for (const name of scheduled.slice(0, Math.max(0, scheduled.length - keep))) {
      try {
        files.remove(folder, name);
      } catch (err) {
        log.warn(`Scheduled backup ${name} not deleted: ${err instanceof Error ? err.message : String(err)}`);
      }
    }
  }

  private fileName(at: Date): string {
    return `home-capital-auto-${dayjs(at).format('YYYY-MM-DD-HHmmss')}-${this.options.version}.db`;
  }

  private save(state: BackupScheduleState): BackupScheduleState {
    this.options.settings.write(state);
    return state;
  }
}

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
