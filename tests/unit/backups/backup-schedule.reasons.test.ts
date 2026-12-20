import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { unwrap } from '../helpers';
import { tempFolder } from '../db/files';
import { BackupSchedule, backupFolder } from '../../../electron/backup-schedule';
import type { BackupFolder } from '../../../electron/backup-schedule';
import type { BackupScheduleSettings } from '@ipc/contract';
import { SettingsFile } from '../../../electron/settings-file';

const temp = tempFolder();

function setup(files: BackupFolder = backupFolder) {
  const folder = path.join(temp.dir, 'backups');
  fs.mkdirSync(folder);
  const clock = { now: new Date(2026, 11, 16, 9, 12) };
  const schedule = new BackupSchedule({
    settings: new SettingsFile(path.join(temp.dir, 'settings.json'), 'backups'),
    create: (destPath) => fs.writeFileSync(destPath, 'backup'),
    version: '0.101.0',
    now: () => clock.now,
    files,
  });
  return { folder, clock, schedule };
}

describe('BackupSchedule reasons', () => {
  it('a backup is made when an older one cannot be deleted: the older one stays until the next backup deletes it', () => {
    let removeFails = true;
    const { folder, clock, schedule } = setup({
      ...backupFolder,
      remove: (dir, name) => {
        if (removeFails) throw new Error('busy');
        backupFolder.remove(dir, name);
      },
    });
    unwrap(schedule.update({ folder, keep: 1 }));
    unwrap(schedule.runNow());
    clock.now = new Date(2026, 11, 17, 9, 12);

    const state = unwrap(schedule.runNow());

    expect(state.last_attempt).toEqual({ at: clock.now.toISOString(), ok: true, message: null });
    expect(fs.readdirSync(folder).sort()).toEqual([
      'home-capital-auto-2026-12-16-091200-0.101.0.db',
      'home-capital-auto-2026-12-17-091200-0.101.0.db',
    ]);

    removeFails = false;
    clock.now = new Date(2026, 11, 18, 9, 12);
    unwrap(schedule.runNow());

    expect(fs.readdirSync(folder)).toEqual(['home-capital-auto-2026-12-18-091200-0.101.0.db']);
  });

  it('a change of the settings never changes the last backup or the last attempt: only the backups write them', () => {
    const { folder, schedule } = setup();
    unwrap(schedule.update({ folder, enabled: true }));
    const before = schedule.state();
    expect(before.last_backup).not.toBeNull();
    const patch = { keep: 5, last_backup: null, last_attempt: null } as Partial<BackupScheduleSettings>;

    const after = unwrap(schedule.update(patch));

    expect(after.keep).toBe(5);
    expect(after.last_backup).toBe(before.last_backup);
    expect(after.last_attempt).toEqual(before.last_attempt);
  });
});
