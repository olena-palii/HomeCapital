import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { createBackup, restoreBackup, runMigrations } from '@db';
import type { DatabasePaths } from '@db';
import { unwrap } from '../helpers';
import { INIT, insertItems, itemIds, tempFolder } from '../db/files';
import { BackupSchedule, backupFolder } from '../../../electron/backup-schedule';
import { SettingsFile } from '../../../electron/settings-file';

const temp = tempFolder();

/** The database of the temp folder with the items 1 and 2, the folder of the backups, and a clock the test moves. */
function setup() {
  const paths = temp.at(temp.migrationsFolder('migrations', [INIT]));
  runMigrations(paths);
  insertItems(paths.dbPath, 1, 2);
  const folder = path.join(temp.dir, 'backups');
  fs.mkdirSync(folder);
  const clock = { now: new Date(2026, 11, 16, 9, 12) };
  const backUp = (destPath: string) => createBackup(paths.dbPath, destPath);
  /** A schedule as main builds it at a start of the app; `create` writes the backup. */
  const start = (create = backUp) =>
    new BackupSchedule({
      settings: new SettingsFile(path.join(temp.dir, 'settings.json'), 'backups'),
      create,
      version: '0.101.0',
      now: () => clock.now,
      files: backupFolder,
    });
  return { paths, folder, clock, schedule: start(), start };
}

/** Another database of the temp folder, to restore a backup into. */
function otherDatabase(paths: DatabasePaths): DatabasePaths {
  const other = { ...paths, dbPath: path.join(temp.dir, 'other.db') };
  runMigrations(other);
  return other;
}

describe('BackupSchedule.runNow', () => {
  it('writes a scheduled backup that Restore Backup accepts, and keeps it as the last backup', () => {
    const { paths, folder, clock, schedule } = setup();
    unwrap(schedule.update({ folder }));
    clock.now = new Date(2026, 11, 16, 9, 12, 34);

    const state = unwrap(schedule.runNow());

    const file = path.join(folder, 'home-capital-auto-2026-12-16-091234-0.101.0.db');
    expect(fs.readdirSync(folder)).toEqual(['home-capital-auto-2026-12-16-091234-0.101.0.db']);
    const other = otherDatabase(paths);
    expect(restoreBackup(file, other)).toEqual({ ok: true });
    expect(itemIds(other.dbPath)).toEqual([1, 2]);
    expect(state.last_backup).toBe(clock.now.toISOString());
    expect(state.last_attempt).toEqual({
      at: clock.now.toISOString(),
      ok: true,
      message: null,
    });
  });
});

describe('BackupSchedule.state', () => {
  it('is off with no folder, Daily, and Keep 3 when settings.json has none', () => {
    const { schedule } = setup();

    expect(schedule.state()).toEqual({
      enabled: false,
      folder: null,
      frequency: 'daily',
      keep: 3,
      last_backup: null,
      last_attempt: null,
    });
  });
});

describe('BackupSchedule settings', () => {
  it('of a settings.json that cannot be read are the defaults, and a change writes the file again', () => {
    const { folder, start } = setup();
    fs.writeFileSync(path.join(temp.dir, 'settings.json'), '{ not json');
    const schedule = start();

    expect(schedule.state().enabled).toBe(false);
    unwrap(schedule.update({ folder }));
    expect(start().state().folder).toBe(folder);
  });

  it('are kept in the section backups of settings.json and read back after a new start', () => {
    const { folder, schedule, start } = setup();
    const file = path.join(temp.dir, 'settings.json');
    fs.writeFileSync(file, JSON.stringify({ other: { kept: true } }));

    unwrap(schedule.update({ folder, frequency: 'weekly', keep: 5 }));

    expect(start().state()).toEqual({
      enabled: false,
      folder,
      frequency: 'weekly',
      keep: 5,
      last_backup: null,
      last_attempt: null,
    });
    const written = JSON.parse(fs.readFileSync(file, 'utf8')) as Record<string, unknown>;
    expect(Object.keys(written)).toEqual(['other', 'backups']);
    expect(written.other).toEqual({ kept: true });
  });
});

describe('BackupSchedule.update', () => {
  it('refuses to turn the schedule on without a folder, and changes nothing', () => {
    const { schedule, start } = setup();

    expect(schedule.update({ enabled: true })).toEqual({ ok: false, issues: [{ message: 'Choose a folder first' }] });
    expect(start().state().enabled).toBe(false);
  });

  it('refuses to take the folder away while the schedule is on', () => {
    const { folder, schedule } = setup();
    unwrap(schedule.update({ folder, enabled: true }));

    expect(schedule.update({ folder: null })).toEqual({ ok: false, issues: [{ message: 'Choose a folder first' }] });
    expect(schedule.state().folder).toBe(folder);
  });

  it.each([0, 101, 2.5, Number.NaN])('refuses Keep %s', (keep) => {
    const { schedule } = setup();

    expect(schedule.update({ keep })).toEqual({
      ok: false,
      issues: [{ field: 'keep', message: 'Keep must be a whole number from 1 to 100' }],
    });
    expect(schedule.state().keep).toBe(3);
  });

  it.each([1, 100])('takes Keep %s', (keep) => {
    const { schedule } = setup();

    expect(unwrap(schedule.update({ keep })).keep).toBe(keep);
  });

  it('runNow refuses without a folder', () => {
    const { schedule } = setup();

    expect(schedule.runNow()).toEqual({ ok: false, issues: [{ message: 'Choose a folder first' }] });
  });
});

describe('BackupSchedule turned on', () => {
  it('makes the first backup at once', () => {
    const { folder, clock, schedule } = setup();
    unwrap(schedule.update({ folder }));

    const state = unwrap(schedule.update({ enabled: true }));

    expect(fs.readdirSync(folder)).toEqual(['home-capital-auto-2026-12-16-091200-0.101.0.db']);
    expect(state.last_backup).toBe(clock.now.toISOString());
  });

  it('makes no backup when a change leaves it on', () => {
    const { folder, clock, schedule } = setup();
    unwrap(schedule.update({ folder, enabled: true }));
    clock.now = new Date(2026, 11, 16, 9, 30);

    unwrap(schedule.update({ frequency: 'weekly' }));

    expect(fs.readdirSync(folder)).toHaveLength(1);
  });
});

describe('BackupSchedule.tick', () => {
  /** The schedule turned on at 2026-12-16 09:12, which made its first backup, with the frequency. */
  function turnedOn(frequency: 'daily' | 'weekly') {
    const ctx = setup();
    unwrap(ctx.schedule.update({ folder: ctx.folder, frequency, keep: 100, enabled: true }));
    return ctx;
  }

  it('makes nothing while the schedule is off', () => {
    const { folder, schedule } = setup();
    unwrap(schedule.update({ folder }));

    schedule.tick();

    expect(fs.readdirSync(folder)).toEqual([]);
  });

  it('makes a backup when none succeeded yet', () => {
    const { folder, clock, start } = setup();
    fs.writeFileSync(
      path.join(temp.dir, 'settings.json'),
      JSON.stringify({ backups: { enabled: true, folder, frequency: 'daily', keep: 3 } }),
    );
    const schedule = start();

    schedule.tick();

    expect(schedule.state().last_backup).toBe(clock.now.toISOString());
    expect(fs.readdirSync(folder)).toHaveLength(1);
  });

  it('Daily makes the next backup once a day has passed since the last one', () => {
    const { folder, clock, schedule } = turnedOn('daily');

    clock.now = new Date(2026, 11, 17, 9, 11);
    schedule.tick();
    expect(fs.readdirSync(folder)).toHaveLength(1);

    clock.now = new Date(2026, 11, 17, 9, 12);
    schedule.tick();
    expect(fs.readdirSync(folder)).toEqual([
      'home-capital-auto-2026-12-16-091200-0.101.0.db',
      'home-capital-auto-2026-12-17-091200-0.101.0.db',
    ]);
  });

  it('Weekly makes the next backup once seven days have passed since the last one', () => {
    const { folder, clock, schedule } = turnedOn('weekly');

    clock.now = new Date(2026, 11, 23, 9, 11);
    schedule.tick();
    expect(fs.readdirSync(folder)).toHaveLength(1);

    clock.now = new Date(2026, 11, 23, 9, 12);
    schedule.tick();
    expect(fs.readdirSync(folder)).toHaveLength(2);
  });

  it('Back up now moves the next one a day after it', () => {
    const { folder, clock, schedule } = turnedOn('daily');
    clock.now = new Date(2026, 11, 16, 20, 0);
    unwrap(schedule.runNow());

    clock.now = new Date(2026, 11, 17, 10, 0);
    schedule.tick();
    expect(fs.readdirSync(folder)).toHaveLength(2);

    clock.now = new Date(2026, 11, 17, 20, 0);
    schedule.tick();
    expect(fs.readdirSync(folder)).toHaveLength(3);
  });
});

describe('BackupSchedule Keep', () => {
  it('after a backup deletes the scheduled backups beyond Keep, oldest first, and no other file', () => {
    const { folder, clock, schedule } = setup();
    const others = [
      'grand-capital-2026-12-01-0.100.0.db',
      'grand-capital-auto-notes.txt',
      'my-auto-backup.db',
      'grand-capital-auto-2026-12-14-0800-0.100.0.db',
    ];
    for (const name of others.slice(0, 3)) fs.writeFileSync(path.join(folder, name), 'mine');
    fs.writeFileSync(path.join(folder, others[3]), 'an older version');
    unwrap(schedule.update({ folder, keep: 2 }));

    unwrap(schedule.runNow());
    clock.now = new Date(2026, 11, 17, 9, 12);
    unwrap(schedule.runNow());
    clock.now = new Date(2026, 11, 18, 9, 12);
    unwrap(schedule.runNow());

    expect(fs.readdirSync(folder).sort()).toEqual(
      [
        'grand-capital-2026-12-01-0.100.0.db',
        'home-capital-auto-2026-12-17-091200-0.101.0.db',
        'home-capital-auto-2026-12-18-091200-0.101.0.db',
        'grand-capital-auto-notes.txt',
        'my-auto-backup.db',
      ].sort(),
    );
  });

  it('counts the scheduled backups of the name before 1.0.0 in Keep, and deletes them first, as they are older', () => {
    const { folder, clock, schedule } = setup();
    const before = [
      'grand-capital-auto-2026-12-14-080000-0.101.0.db',
      'grand-capital-auto-2026-12-15-080000-0.101.0.db',
    ];
    for (const name of before) fs.writeFileSync(path.join(folder, name), 'an older name');
    unwrap(schedule.update({ folder, keep: 2 }));

    clock.now = new Date(2026, 11, 17, 9, 12);
    unwrap(schedule.runNow());

    expect(fs.readdirSync(folder).sort()).toEqual([
      'grand-capital-auto-2026-12-15-080000-0.101.0.db',
      'home-capital-auto-2026-12-17-091200-0.101.0.db',
    ]);
  });

  it('a lower Keep deletes the extra backups at the next backup, not at once', () => {
    const { folder, clock, schedule } = setup();
    unwrap(schedule.update({ folder }));
    for (const day of [14, 15, 16]) {
      clock.now = new Date(2026, 11, day, 9, 12);
      unwrap(schedule.runNow());
    }

    unwrap(schedule.update({ keep: 1 }));
    expect(fs.readdirSync(folder)).toHaveLength(3);

    clock.now = new Date(2026, 11, 17, 9, 12);
    unwrap(schedule.runNow());
    expect(fs.readdirSync(folder)).toEqual(['home-capital-auto-2026-12-17-091200-0.101.0.db']);
  });
});

describe('BackupSchedule failure', () => {
  /** The messages `onFailed` was told. */
  function failures(schedule: BackupSchedule): string[] {
    const told: string[] = [];
    schedule.onFailed((message) => told.push(message));
    return told;
  }

  it('of a folder that is gone is kept as the last attempt with its reason, and told to onFailed', () => {
    const { folder, clock, schedule } = setup();
    unwrap(schedule.update({ folder, enabled: true }));
    const told = failures(schedule);
    fs.rmSync(folder, { recursive: true });
    clock.now = new Date(2026, 11, 17, 10, 12);

    schedule.tick();

    expect(schedule.state().last_attempt).toEqual({
      at: clock.now.toISOString(),
      ok: false,
      message: 'folder not found',
    });
    expect(schedule.state().last_backup).toBe(new Date(2026, 11, 16, 9, 12).toISOString());
    expect(told).toEqual(['folder not found']);
  });

  it('of a folder without access deletes nothing', () => {
    const { folder, clock, schedule } = setup();
    unwrap(schedule.update({ folder, keep: 1 }));
    unwrap(schedule.runNow());
    const told = failures(schedule);
    fs.chmodSync(folder, 0o500);
    try {
      clock.now = new Date(2026, 11, 17, 9, 12);

      expect(unwrap(schedule.runNow()).last_attempt).toMatchObject({ ok: false, message: 'no access to the folder' });

      expect(fs.readdirSync(folder)).toEqual(['home-capital-auto-2026-12-16-091200-0.101.0.db']);
      expect(told).toEqual(['no access to the folder']);
    } finally {
      fs.chmodSync(folder, 0o700);
    }
  });

  it('of a name already taken keeps the file there, deletes nothing, and is told to onFailed', () => {
    const { folder, schedule } = setup();
    unwrap(schedule.update({ folder, keep: 1 }));
    unwrap(schedule.runNow());
    const name = 'home-capital-auto-2026-12-16-091200-0.101.0.db';
    const before = fs.readFileSync(path.join(folder, name));
    const told = failures(schedule);

    const state = unwrap(schedule.runNow());

    const reason = `a file named ${name} is already in the folder`;
    expect(state.last_attempt).toMatchObject({ ok: false, message: reason });
    expect(fs.readdirSync(folder)).toEqual([name]);
    expect(fs.readFileSync(path.join(folder, name))).toEqual(before);
    expect(told).toEqual([reason]);
  });

  it('of the backup itself keeps its message, deletes nothing, and the next tick tries again', () => {
    let full = false;
    const { paths, folder, clock, start } = setup();
    const schedule = start((destPath) => {
      if (full) throw new Error('database or disk is full');
      createBackup(paths.dbPath, destPath);
    });
    unwrap(schedule.update({ folder, keep: 1, enabled: true }));
    const told = failures(schedule);
    full = true;
    clock.now = new Date(2026, 11, 17, 9, 12);

    schedule.tick();
    expect(schedule.state().last_attempt).toMatchObject({ ok: false, message: 'database or disk is full' });
    expect(fs.readdirSync(folder)).toEqual(['home-capital-auto-2026-12-16-091200-0.101.0.db']);

    full = false;
    clock.now = new Date(2026, 11, 17, 10, 12);
    schedule.tick();
    expect(schedule.state().last_attempt).toEqual({
      at: clock.now.toISOString(),
      ok: true,
      message: null,
    });
    expect(fs.readdirSync(folder)).toEqual(['home-capital-auto-2026-12-17-101200-0.101.0.db']);
    expect(told).toEqual(['database or disk is full']);
  });
});

describe('BackupSchedule.pause', () => {
  it('while paused, tick and Back up now make no backup and change nothing; resumed, a due backup is made', () => {
    const { folder, schedule } = setup();
    unwrap(schedule.update({ folder }));
    schedule.pause(true);
    unwrap(schedule.update({ enabled: true }));
    const before = schedule.state();

    schedule.tick();
    expect(unwrap(schedule.runNow())).toEqual(before);

    expect(fs.readdirSync(folder)).toEqual([]);
    expect(schedule.state()).toEqual(before);
    schedule.pause(false);
    schedule.tick();
    expect(fs.readdirSync(folder)).toHaveLength(1);
  });
});
