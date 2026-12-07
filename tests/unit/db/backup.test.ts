import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import Database from 'better-sqlite3';
import { createBackup, openDb, restoreBackup, runMigrations } from '@db';
import { createServices } from '@services';
import { unwrap } from '../helpers';
import { FakeRatesClient, NOW } from '../rates/helpers';
import { ADD_COLUMN, INIT, insertItems, itemIds, tempFolder } from './files';

const temp = tempFolder();

/** A migration the version of the tests does not have. */
const BAD_EXTRA = { tag: '0002_extra', sql: 'CREATE TABLE extra (id INTEGER)' };

/** The database at the migrations of `steps`, with the items of `ids`. */
function database(ids: number[], steps = [INIT, ADD_COLUMN]) {
  const paths = temp.at(temp.migrationsFolder(`v${steps.length}`, steps));
  runMigrations(paths);
  insertItems(paths.dbPath, ...ids);
  return paths;
}

describe('createBackup', () => {
  it('a created backup opens as a database with the same rows', () => {
    const { dbPath } = database([1, 2]);
    const file = path.join(temp.dir, 'backup.db');

    createBackup(dbPath, file);

    expect(itemIds(file)).toEqual([1, 2]);
  });

  it('a backup that cannot be written leaves no partial file', () => {
    const { dbPath } = database([1, 2]);
    // A folder that is not empty cannot be replaced by the backup file.
    const file = path.join(temp.dir, 'taken');
    fs.mkdirSync(file);
    fs.writeFileSync(path.join(file, 'kept.txt'), 'mine');

    expect(() => createBackup(dbPath, file)).toThrow();

    expect(fs.readdirSync(temp.dir).filter((f) => f.startsWith('taken'))).toEqual(['taken']);
  });

  it('creating a backup replaces a file of the same name', () => {
    const { dbPath } = database([1, 2]);
    const file = path.join(temp.dir, 'backup.db');
    fs.writeFileSync(file, 'an older file');

    createBackup(dbPath, file);

    expect(itemIds(file)).toEqual([1, 2]);
  });
});

/** A backup of a database at the migrations of `steps` with the items of `ids`, made in a folder of its own. */
function backup(ids: number[], steps = [INIT, ADD_COLUMN]) {
  const other = path.join(temp.dir, 'other');
  fs.mkdirSync(other, { recursive: true });
  const db = path.join(other, `${steps.length}.db`);
  runMigrations({
    dbPath: db,
    migrationsFolder: temp.migrationsFolder(`backup-v${steps.length}`, steps),
    snapshotsFolder: other,
  });
  insertItems(db, ...ids);
  const file = path.join(temp.dir, `backup-${steps.length}.db`);
  createBackup(db, file);
  return file;
}

describe('restoreBackup', () => {
  it('a backup with the same migrations is restored: the database has its rows', () => {
    const paths = database([1, 2]);
    const file = backup([7]);

    expect(restoreBackup(file, paths)).toEqual({ ok: true });

    expect(itemIds(paths.dbPath)).toEqual([7]);
  });

  it('a backup with fewer migrations is restored and the rest are applied', () => {
    const paths = database([1, 2]);
    const file = backup([7], [INIT]);

    expect(restoreBackup(file, paths)).toEqual({ ok: true });

    expect(itemIds(paths.dbPath)).toEqual([7]);
    expect(runMigrations(paths)).toEqual({ success: true, newDatabaseCreated: false, databaseMigrationApplied: false });
  });

  it('the database of before a restore is kept as a snapshot', () => {
    const paths = database([1, 2]);

    restoreBackup(backup([7]), paths);

    expect(temp.snapshots()).toHaveLength(1);
    expect(itemIds(path.join(temp.snapshotsFolder(), temp.snapshots()[0]))).toEqual([1, 2]);
  });

  it('a restore does not change the backup file', () => {
    const paths = database([1, 2]);
    const file = backup([7], [INIT]);
    const before = fs.readFileSync(file);

    restoreBackup(file, paths);

    expect(fs.readFileSync(file)).toEqual(before);
  });

  it('a backup with a migration the version does not have is refused with its name, and the database stays', () => {
    const paths = database([1, 2], [INIT]);
    const before = fs.readFileSync(paths.dbPath);

    expect(restoreBackup(backup([7], [INIT, ADD_COLUMN]), paths)).toEqual({
      ok: false,
      message:
        'This backup was made with a migration this version does not have: 0001_add_column. Restore a backup made before it.',
    });
    expect(fs.readFileSync(paths.dbPath)).toEqual(before);
    expect(temp.snapshots()).toEqual([]);
  });

  it('a file that is not a database of the app is refused, and the database stays', () => {
    const paths = database([1, 2]);
    const before = fs.readFileSync(paths.dbPath);
    const file = path.join(temp.dir, 'other.db');
    const other = new Database(file);
    other.exec('CREATE TABLE notes (text TEXT)');
    other.close();

    expect(restoreBackup(file, paths)).toEqual({ ok: false, message: 'This file is not a Grand Capital database.' });
    expect(fs.readFileSync(paths.dbPath)).toEqual(before);
  });

  it('a file that cannot be read is refused with the reason', () => {
    const paths = database([1, 2]);
    const file = path.join(temp.dir, 'notes.txt');
    fs.writeFileSync(file, 'plain text that is long enough to be read as the header of a database file');

    expect(restoreBackup(file, paths)).toEqual({
      ok: false,
      message: 'This file cannot be read: file is not a database.',
    });
  });

  it('a backup whose migration fails is refused with the error, the database stays, and no snapshot is made', () => {
    // Fails on a database that has the item 7 already.
    const steps = [INIT, ADD_COLUMN, { tag: '0002_item_seven', sql: 'INSERT INTO items (id) VALUES (7)' }];
    const paths = database([1, 2], steps);
    const before = fs.readFileSync(paths.dbPath);

    const result = restoreBackup(backup([7], [INIT]), paths);

    expect(result).toEqual({
      ok: false,
      message: expect.stringMatching(/^A migration failed: UNIQUE constraint failed: items\.id\.$/) as string,
    });
    expect(fs.readFileSync(paths.dbPath)).toEqual(before);
    expect(temp.snapshots()).toEqual([]);
    expect(fs.readdirSync(temp.dir).filter((f) => f.startsWith('data.db'))).toEqual(['data.db']);
  });

  it('a swap that fails leaves the database in its place and no copy, and throws', () => {
    const paths = database([1, 2]);
    makeFolder(paths.snapshotsFolder);
    // The database cannot be moved into a folder that takes no files.
    const lock = () => fs.chmodSync(paths.snapshotsFolder, 0o500);
    try {
      expect(() => restoreBackup(backup([7]), paths, lock)).toThrow();
    } finally {
      fs.chmodSync(paths.snapshotsFolder, 0o700);
    }

    expect(itemIds(paths.dbPath)).toEqual([1, 2]);
    expect(fs.readdirSync(temp.dir).filter((f) => f.startsWith('data.db'))).toEqual(['data.db']);
  });

  it('beforeSwap is called once, after the checks and before the database file changes', () => {
    const paths = database([1, 2]);
    const seen: number[][] = [];
    const beforeSwap = () => seen.push(itemIds(paths.dbPath));

    restoreBackup(backup([8], [INIT, ADD_COLUMN, BAD_EXTRA]), paths, beforeSwap);
    expect(seen).toEqual([]);
    restoreBackup(backup([7]), paths, beforeSwap);

    expect(seen).toEqual([[1, 2]]);
  });
});

/** Makes an empty folder. */
function makeFolder(folder: string) {
  fs.mkdirSync(folder, { recursive: true });
}

describe('restoreBackup of the app', () => {
  it('a backup restored brings the formats back', () => {
    const paths = temp.at(path.resolve('electron/db/migrations'));
    runMigrations(paths);
    const names = () => {
      const db = openDb(paths.dbPath);
      const services = createServices(db, new FakeRatesClient(() => undefined), () => NOW);
      const stored = services.statementFormats.all().map((format) => format.name);
      db.close();
      return stored;
    };
    const db = openDb(paths.dbPath);
    const services = createServices(db, new FakeRatesClient(() => undefined), () => NOW);
    const north = unwrap(services.institutions.create({ name: 'Northbank', kind: 'bank' }));
    const account = unwrap(services.accounts.create({ institution_id: north.id, name: 'Current' }));
    const format = unwrap(
      services.statementFormats.create({
        name: 'Card',
        institution_id: north.id,
        account: String(account.id),
        header: ['Date', 'Amount'],
        steps: [
          {
            name: 'Cards',
            filters: [],
            columns: { Date: 'date', Amount: 'original_amount' },
            fixed: {},
            sign: 'as-is',
          },
        ],
      }),
    );
    const file = path.join(temp.dir, 'backup.db');
    createBackup(paths.dbPath, file);
    unwrap(services.statementFormats.batchDelete([format.id]));
    db.close();
    expect(names()).toEqual([]);

    expect(restoreBackup(file, paths)).toEqual({ ok: true });

    expect(names()).toEqual(['Card']);
  });
});
