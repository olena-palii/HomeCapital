import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import Database from 'better-sqlite3';
import { runMigrations, defaultCreateBackup } from '@db';

let tmpDir: string;
const dbPath = () => path.join(tmpDir, 'data.db');
const backupPath = () => dbPath() + '.backup';

beforeEach(() => {
  tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'migrator-'));
});
afterEach(() => {
  fs.rmSync(tmpDir, { recursive: true, force: true });
});

type Step = { tag: string; sql: string };

function makeMigrationsFolder(name: string, steps: Step[]): string {
  const folder = path.join(tmpDir, name);
  fs.mkdirSync(path.join(folder, 'meta'), { recursive: true });
  // Deterministic `when` per tag so the same migration has the same timestamp across folders —
  // Drizzle's migrate() skips entries whose `when` is ≤ the last applied `created_at`.
  const entries = steps.map((s, idx) => ({
    idx,
    version: '6',
    when: 1_700_000_000_000 + idx,
    tag: s.tag,
    breakpoints: true,
  }));
  fs.writeFileSync(
    path.join(folder, 'meta/_journal.json'),
    JSON.stringify({ version: '7', dialect: 'sqlite', entries }),
  );
  for (const s of steps) fs.writeFileSync(path.join(folder, `${s.tag}.sql`), s.sql);
  return folder;
}

const INIT: Step = { tag: '0000_init', sql: 'CREATE TABLE items (id INTEGER PRIMARY KEY)' };
const ADD_COLUMN: Step = { tag: '0001_add_column', sql: 'ALTER TABLE items ADD COLUMN name TEXT' };
const BAD: Step = { tag: '0002_bad', sql: 'THIS IS NOT SQL' };
const AFTER_BAD: Step = { tag: '0003_after_bad', sql: 'CREATE TABLE never_created (id INTEGER)' };

describe('runMigrations', () => {
  it('creates the DB and applies all migrations on first run', () => {
    const folder = makeMigrationsFolder('v1', [INIT]);

    const result = runMigrations(dbPath(), folder);

    expect(result).toEqual({
      success: true,
      message: 'Migration succeeded',
      newDatabaseCreated: true,
      databaseMigrationApplied: true,
      databaseRestored: false,
    });
    expect(fs.existsSync(dbPath())).toBe(true);
    expect(fs.existsSync(backupPath())).toBe(false);

    const db = new Database(dbPath());
    const rows = db.prepare('SELECT hash FROM __drizzle_migrations').all();
    expect(rows).toHaveLength(1);
    db.close();
  });

  it('is idempotent and clears any stale backup when no migrations are pending', () => {
    const folder = makeMigrationsFolder('v1', [INIT]);
    runMigrations(dbPath(), folder);
    fs.writeFileSync(backupPath(), 'stale backup content');

    const result = runMigrations(dbPath(), folder);

    expect(result).toEqual({
      success: true,
      message: 'Migration succeeded',
      newDatabaseCreated: false,
      databaseMigrationApplied: false,
      databaseRestored: false,
    });
    expect(fs.existsSync(backupPath())).toBe(false);
  });

  it('applies only newly-bundled migrations and cleans up the backup on success', () => {
    const v1 = makeMigrationsFolder('v1', [INIT]);
    runMigrations(dbPath(), v1);
    const v2 = makeMigrationsFolder('v2', [INIT, ADD_COLUMN]);

    const result = runMigrations(dbPath(), v2);

    expect(result).toEqual({
      success: true,
      message: 'Migration succeeded',
      newDatabaseCreated: false,
      databaseMigrationApplied: true,
      databaseRestored: false,
    });
    expect(fs.existsSync(backupPath())).toBe(false);

    const db = new Database(dbPath());
    const cols = db.prepare('PRAGMA table_info(items)').all() as { name: string }[];
    expect(cols.map((c) => c.name).sort()).toEqual(['id', 'name']);
    db.close();
  });

  it('rolls back earlier successful migrations and never runs later ones when one fails', () => {
    const v1 = makeMigrationsFolder('v1', [INIT]);
    runMigrations(dbPath(), v1);
    const v2 = makeMigrationsFolder('v2', [INIT, ADD_COLUMN, BAD, AFTER_BAD]);

    const result = runMigrations(dbPath(), v2);

    expect(result.success).toBe(false);
    expect(fs.existsSync(backupPath())).toBe(false);

    const db = new Database(dbPath());
    const cols = db.prepare('PRAGMA table_info(items)').all() as { name: string }[];
    expect(cols.map((c) => c.name)).toEqual(['id']); // ADD_COLUMN was rolled back
    expect(() => db.prepare('SELECT * FROM never_created').all()).toThrow(); // AFTER_BAD never ran
    const applied = db.prepare('SELECT hash FROM __drizzle_migrations').all();
    expect(applied).toHaveLength(1);
    db.close();
  });

  it('reports backup failure and leaves the DB untouched', () => {
    const v1 = makeMigrationsFolder('v1', [INIT]);
    runMigrations(dbPath(), v1);
    const before = fs.readFileSync(dbPath());
    const v2 = makeMigrationsFolder('v2', [INIT, ADD_COLUMN]);

    const result = runMigrations(dbPath(), v2, {
      createBackup: () => {
        throw new Error('disk full');
      },
    });

    expect(result).toEqual({ success: false, message: 'Backup failed. Error: disk full' });
    expect(fs.readFileSync(dbPath())).toEqual(before);
    expect(fs.existsSync(backupPath())).toBe(false);
  });

  it('reports both errors and keeps the backup when restore fails', () => {
    const v1 = makeMigrationsFolder('v1', [INIT]);
    runMigrations(dbPath(), v1);
    const v2 = makeMigrationsFolder('v2', [INIT, BAD]);

    const result = runMigrations(dbPath(), v2, {
      restoreBackup: () => {
        throw new Error('disk full');
      },
    });

    expect(result.success).toBe(false);
    expect(result.message).toContain('Restore also failed: disk full');
    expect(result.message).toContain(`Backup at ${backupPath()}`);
    expect(fs.existsSync(backupPath())).toBe(true); // kept for next-launch recovery
  });

  it('deletes the partially-written DB when first-run migration fails', () => {
    const folder = makeMigrationsFolder('v1', [INIT, BAD]);
    expect(fs.existsSync(dbPath())).toBe(false);

    const result = runMigrations(dbPath(), folder);

    expect(result.success).toBe(false);
    expect(fs.existsSync(dbPath())).toBe(false);
    expect(fs.existsSync(backupPath())).toBe(false);
  });

  it('uses a backup left by a prior failed-restore run instead of overwriting it', () => {
    // Step 1: seed data.db with INIT + one row.
    const v1 = makeMigrationsFolder('v1', [INIT]);
    runMigrations(dbPath(), v1);
    const seed = new Database(dbPath());
    seed.exec('INSERT INTO items (id) VALUES (42)');
    seed.close();
    const pristine = fs.readFileSync(dbPath());

    // Step 2: first attempt — failing migration + failing restore leaves a backup.
    const v2 = makeMigrationsFolder('v2', [INIT, BAD]);
    const firstResult = runMigrations(dbPath(), v2, {
      restoreBackup: () => {
        throw new Error('disk full');
      },
    });
    expect(firstResult.success).toBe(false);
    expect(fs.existsSync(backupPath())).toBe(true);

    // Simulate the corruption that motivated keeping the backup.
    fs.writeFileSync(dbPath(), 'corrupt');

    // Step 3: user reopens the app — second attempt with real defaults.
    // The existing backup must not be overwritten, and a failing migration
    // must restore from it, yielding pristine state.
    const secondResult = runMigrations(dbPath(), v2);

    expect(secondResult.success).toBe(false);
    expect(fs.readFileSync(dbPath())).toEqual(pristine);
    expect(fs.existsSync(backupPath())).toBe(false); // restore succeeded, backup cleaned up
  });

  it('restores from an existing backup when the DB file is missing', () => {
    // Seed data.db with INIT + one row, then snapshot it.
    const v1 = makeMigrationsFolder('v1', [INIT]);
    runMigrations(dbPath(), v1);
    const seed = new Database(dbPath());
    seed.exec('INSERT INTO items (id) VALUES (42)');
    seed.close();
    const pristine = fs.readFileSync(dbPath());
    fs.copyFileSync(dbPath(), backupPath());

    // Simulate the DB being removed (user reset, OS/sync tool, etc.) while the
    // backup remains. The next launch must recover instead of silently starting fresh.
    fs.rmSync(dbPath());

    const result = runMigrations(dbPath(), v1);

    expect(result).toEqual({
      success: true,
      message: 'Migration succeeded',
      newDatabaseCreated: false,
      databaseMigrationApplied: false,
      databaseRestored: true,
    });
    expect(fs.readFileSync(dbPath())).toEqual(pristine);
    expect(fs.existsSync(backupPath())).toBe(false);
  });
});

describe('runMigrations created flag', () => {
  it('reports created for a new database file and not for an existing one', () => {
    const folder = makeMigrationsFolder('v1', [INIT]);
    expect(runMigrations(dbPath(), folder)).toMatchObject({ success: true, newDatabaseCreated: true });
    expect(runMigrations(dbPath(), folder)).toMatchObject({ success: true, newDatabaseCreated: false });
  });

  it('reports not created when the DB file is restored from a backup', () => {
    const folder = makeMigrationsFolder('v1', [INIT]);
    runMigrations(dbPath(), folder);
    fs.copyFileSync(dbPath(), backupPath());
    fs.rmSync(dbPath());
    expect(runMigrations(dbPath(), folder)).toMatchObject({ success: true, newDatabaseCreated: false });
  });
});

describe('defaultCreateBackup', () => {
  it('preserves an existing backup rather than overwriting it', () => {
    const src = path.join(tmpDir, 'src.db');
    const dest = path.join(tmpDir, 'src.db.backup');
    fs.writeFileSync(src, 'new content');
    fs.writeFileSync(dest, 'existing backup');

    defaultCreateBackup(src, dest);

    expect(fs.readFileSync(dest, 'utf-8')).toBe('existing backup');
  });

  it('copies src to dest when dest does not exist', () => {
    const src = path.join(tmpDir, 'src.db');
    const dest = path.join(tmpDir, 'src.db.backup');
    fs.writeFileSync(src, 'content');

    defaultCreateBackup(src, dest);

    expect(fs.readFileSync(dest, 'utf-8')).toBe('content');
  });
});

describe('app migrations', () => {
  const appFolder = path.resolve('electron/db/migrations');

  /** A copy of the app's migrations up to and including `lastTag`, as an older version shipped them. */
  function appMigrationsUpTo(lastTag: string): string {
    const journal = JSON.parse(fs.readFileSync(path.join(appFolder, 'meta/_journal.json'), 'utf-8')) as {
      entries: { tag: string }[];
    };
    const last = journal.entries.findIndex((e) => e.tag === lastTag);
    const entries = journal.entries.slice(0, last + 1);
    const folder = path.join(tmpDir, 'older');
    fs.mkdirSync(path.join(folder, 'meta'), { recursive: true });
    fs.writeFileSync(path.join(folder, 'meta/_journal.json'), JSON.stringify({ ...journal, entries }));
    for (const e of entries) fs.copyFileSync(path.join(appFolder, `${e.tag}.sql`), path.join(folder, `${e.tag}.sql`));
    return folder;
  }

  it('a new database has every country, the institution Cash, and the income category Unknown, all preloaded', () => {
    runMigrations(dbPath(), appFolder);
    const db = new Database(dbPath());
    const countries = db.prepare('SELECT code, name, origin FROM countries').all() as {
      code: string;
      name: string;
      origin: string;
    }[];
    expect(countries).toHaveLength(249);
    expect(countries).toContainEqual({ code: 'UA', name: 'Ukraine', origin: 'preloaded' });
    expect(new Set(countries.map((c) => c.origin))).toEqual(new Set(['preloaded']));
    expect(db.prepare('SELECT id, code, name, kind, origin FROM institutions').all()).toEqual([
      { id: 0, code: null, name: 'Cash', kind: 'cash', origin: 'preloaded' },
    ]);
    expect(db.prepare('SELECT id, name, color, origin FROM income_categories').all()).toEqual([
      { id: 0, name: 'Unknown', color: '#d1d5db', origin: 'preloaded' },
    ]);
    db.close();
  });

  it('a new database has the investments table, its converted amounts, and its list view, all empty', () => {
    runMigrations(dbPath(), appFolder);
    const db = new Database(dbPath());
    for (const table of ['investments', 'investments_converted', 'investments_list'])
      expect(db.prepare(`SELECT * FROM ${table}`).all()).toEqual([]);
    db.close();
  });

  it('a new database has the stock prices, the days asked for them, and the status of a stock', () => {
    runMigrations(dbPath(), appFolder);
    const db = new Database(dbPath());
    for (const table of ['stock_prices', 'stock_price_syncs'])
      expect(db.prepare(`SELECT * FROM ${table}`).all()).toEqual([]);
    db.prepare(`INSERT INTO stocks (ticker) VALUES ('VT')`).run();
    expect(db.prepare('SELECT ticker, status FROM stocks').all()).toEqual([{ ticker: 'VT', status: 'ok' }]);
    db.close();
  });

  it('a database of the previous version keeps its categories and loses only their type', () => {
    runMigrations(dbPath(), appMigrationsUpTo('0008_rate_syncs'));
    const old = new Database(dbPath());
    old
      .prepare(
        "INSERT INTO categories (name, type, mandatory, regular, color) VALUES ('Rent', 'taxes', 1, 0, '#123456')",
      )
      .run();
    old.close();

    expect(runMigrations(dbPath(), appFolder).success).toBe(true);

    const db = new Database(dbPath());
    const columns = (db.prepare('PRAGMA table_info(categories)').all() as { name: string }[]).map((c) => c.name);
    expect(columns).not.toContain('type');
    expect(db.prepare("SELECT name, mandatory, regular, color FROM categories WHERE name = 'Rent'").get()).toEqual({
      name: 'Rent',
      mandatory: 1,
      regular: 0,
      color: '#123456',
    });
    db.close();
  });

  it('a database of the previous version keeps its taxes and commissions with their converted amounts: other becomes unknown, investment becomes broker; categories get the target expenses', () => {
    runMigrations(dbPath(), appMigrationsUpTo('0012_expense_subscription'));
    const old = new Database(dbPath());
    const insert = (table: string, type: string) =>
      old
        .prepare(
          `INSERT INTO ${table} (date, original_amount, original_currency, type) VALUES ('2025-01-01', 1, 'EUR', ?)`,
        )
        .run(type);
    for (const type of ['other', 'investment', 'atm']) insert('commissions', type);
    for (const type of ['other', 'social']) insert('taxes', type);
    old.prepare("INSERT INTO categories (name, color) VALUES ('Rent', '#123456')").run();
    for (const table of ['commissions', 'taxes'])
      old
        .prepare(
          `INSERT INTO ${table}_converted (source_id, date, original_amount, original_currency, currency, amount, rate_match) VALUES (1, '2025-01-01', 1, 'EUR', 'USD', 1.1, 'exact')`,
        )
        .run();
    old.close();

    expect(runMigrations(dbPath(), appFolder).success).toBe(true);

    const db = new Database(dbPath());
    expect(db.prepare('SELECT type, investment FROM commissions ORDER BY id').all()).toEqual([
      { type: 'unknown', investment: 0 },
      { type: 'broker', investment: 1 },
      { type: 'atm', investment: 0 },
    ]);
    expect(db.prepare('SELECT type FROM taxes ORDER BY id').all()).toEqual([{ type: 'unknown' }, { type: 'social' }]);
    expect(db.prepare("SELECT target FROM categories WHERE name = 'Rent'").get()).toEqual({ target: 'expenses' });
    // The converted amounts stay.
    for (const table of ['commissions', 'taxes'])
      expect(db.prepare(`SELECT source_id, amount FROM ${table}_converted`).all()).toEqual([
        { source_id: 1, amount: 1.1 },
      ]);
    db.close();
  });

  it('a database of the previous version gets a stock per ticker of its dividends, and every dividend points at its stock', () => {
    runMigrations(dbPath(), appMigrationsUpTo('0015_dividend_category'));
    const old = new Database(dbPath());
    old.prepare("INSERT INTO institutions (name, code, kind) VALUES ('Interactive Brokers', 'IBKR', 'broker')").run();
    for (const [date, stock] of [
      ['2025-01-01', 'VT'],
      ['2025-02-01', 'AAPL'],
      ['2025-03-01', 'VT'],
    ])
      old
        .prepare(
          "INSERT INTO dividends (date, original_amount, original_currency, broker_id, stock, description) VALUES (?, 5, 'EUR', 1, ?, 'Q')",
        )
        .run(date, stock);
    old
      .prepare(
        "INSERT INTO dividends_converted (source_id, date, original_amount, original_currency, currency, amount, rate_match) VALUES (1, '2025-01-01', 5, 'EUR', 'USD', 5.5, 'exact')",
      )
      .run();
    old.close();

    expect(runMigrations(dbPath(), appFolder).success).toBe(true);

    const db = new Database(dbPath());
    expect(db.prepare('SELECT ticker, asset_class, currency FROM stocks ORDER BY ticker').all()).toEqual([
      { ticker: 'AAPL', asset_class: null, currency: null },
      { ticker: 'VT', asset_class: null, currency: null },
    ]);
    expect(
      db
        .prepare(
          'SELECT d.date, s.ticker, d.broker_id, d.category_id, d.description FROM dividends d JOIN stocks s ON s.id = d.stock_id ORDER BY d.id',
        )
        .all(),
    ).toEqual([
      { date: '2025-01-01', ticker: 'VT', broker_id: 1, category_id: 0, description: 'Q' },
      { date: '2025-02-01', ticker: 'AAPL', broker_id: 1, category_id: 0, description: 'Q' },
      { date: '2025-03-01', ticker: 'VT', broker_id: 1, category_id: 0, description: 'Q' },
    ]);
    const columns = (db.prepare('PRAGMA table_info(dividends)').all() as { name: string }[]).map((c) => c.name);
    expect(columns).not.toContain('stock');
    // The converted amounts stay.
    expect(db.prepare('SELECT source_id, amount FROM dividends_converted').all()).toEqual([
      { source_id: 1, amount: 5.5 },
    ]);
    db.close();
  });
});
