import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import Database from 'better-sqlite3';
import { drizzle } from 'drizzle-orm/better-sqlite3';
import { migrate } from 'drizzle-orm/better-sqlite3/migrator';
import { runMigrations } from '@db';
import { ADD_COLUMN, BAD, INIT, tempFolder } from './files';
import type { Step } from './files';

const temp = tempFolder();
const { dbPath, snapshotsFolder, at, snapshots } = temp;
const makeMigrationsFolder = temp.migrationsFolder;

/** Applies the migrations as a version of before `__app_migrations` did: Drizzle alone, on the database itself. */
function migrateWithoutNames(migrationsFolder: string) {
  const sqlite = new Database(dbPath());
  migrate(drizzle(sqlite), { migrationsFolder });
  sqlite.close();
}

/** Adds a row to the table `items` of the database. */
function insertItem(id: number) {
  const db = new Database(dbPath());
  db.prepare('INSERT INTO items (id) VALUES (?)').run(id);
  db.close();
}

/** Rows of the table `items` of the database. */
function rows() {
  const db = new Database(dbPath());
  try {
    return db.prepare('SELECT * FROM items').all();
  } finally {
    db.close();
  }
}

/** Columns of the table `items` of the database. */
function columns() {
  const db = new Database(dbPath());
  try {
    return (db.prepare('PRAGMA table_info(items)').all() as { name: string }[]).map((c) => c.name);
  } finally {
    db.close();
  }
}

const OTHER: Step = { tag: '0001_other', sql: 'CREATE TABLE other (id INTEGER)', when: 1_700_000_000_005 };
const AFTER_BAD: Step = { tag: '0003_after_bad', sql: 'CREATE TABLE never_created (id INTEGER)' };

describe('runMigrations', () => {
  it('creates the database and applies all migrations on first run, with no snapshot', () => {
    const folder = makeMigrationsFolder('v1', [INIT]);

    const result = runMigrations(at(folder));

    expect(result).toEqual({ success: true, newDatabaseCreated: true, databaseMigrationApplied: true });
    const db = new Database(dbPath());
    expect(db.prepare('SELECT created_at FROM __drizzle_migrations').all()).toEqual([
      { created_at: 1_700_000_000_000 },
    ]);
    db.close();
    expect(snapshots()).toEqual([]);
  });

  it('applies pending migrations and keeps the database of before as a snapshot', () => {
    runMigrations(at(makeMigrationsFolder('v1', [INIT])));
    insertItem(42);
    const before = fs.readFileSync(dbPath());

    const result = runMigrations(at(makeMigrationsFolder('v2', [INIT, ADD_COLUMN])));

    expect(result).toEqual({ success: true, newDatabaseCreated: false, databaseMigrationApplied: true });
    expect(columns()).toEqual(['id', 'name']);
    expect(rows()).toEqual([{ id: 42, name: null }]);
    expect(snapshots()).toHaveLength(1);
    expect(fs.readFileSync(path.join(snapshotsFolder(), snapshots()[0]))).toEqual(before);
  });

  it('makes no snapshot when no migration is pending', () => {
    const folder = makeMigrationsFolder('v1', [INIT]);
    runMigrations(at(folder));

    const result = runMigrations(at(folder));

    expect(result).toEqual({ success: true, newDatabaseCreated: false, databaseMigrationApplied: false });
    expect(snapshots()).toEqual([]);
  });

  it('copies nothing when no migration is pending and every migration is named', () => {
    const folder = makeMigrationsFolder('v1', [INIT]);
    runMigrations(at(folder));
    // A folder that takes no new file: a copy of the database would fail.
    fs.chmodSync(temp.dir, 0o500);
    try {
      expect(runMigrations(at(folder))).toEqual({
        success: true,
        newDatabaseCreated: false,
        databaseMigrationApplied: false,
      });
    } finally {
      fs.chmodSync(temp.dir, 0o700);
    }
  });

  it('a failed migration leaves the database file as it was and makes no snapshot', () => {
    runMigrations(at(makeMigrationsFolder('v1', [INIT])));
    insertItem(42);
    const before = fs.readFileSync(dbPath());

    const result = runMigrations(at(makeMigrationsFolder('v2', [INIT, ADD_COLUMN, BAD, AFTER_BAD])));

    expect(result.success).toBe(false);
    expect(result.success ? '' : result.message).toMatch(/^A migration failed: .+\.$/);
    expect(fs.readFileSync(dbPath())).toEqual(before);
    expect(snapshots()).toEqual([]);
    expect(fs.readdirSync(temp.dir).filter((f) => f.startsWith('data.db'))).toEqual(['data.db']);
  });

  it('fails without running anything when the database has a migration the folder does not have, and names it', () => {
    runMigrations(at(makeMigrationsFolder('v2', [INIT, ADD_COLUMN])));
    const before = fs.readFileSync(dbPath());

    const result = runMigrations(at(makeMigrationsFolder('other', [INIT, OTHER])));

    expect(result).toEqual({
      success: false,
      message: 'It has a migration this version does not have: 0001_add_column.',
    });
    expect(fs.readFileSync(dbPath())).toEqual(before);
    expect(snapshots()).toEqual([]);
  });

  it('fails when a recorded migration was replaced by one of an earlier time in the folder', () => {
    const recorded = { ...ADD_COLUMN, when: 1_700_000_000_010 };
    runMigrations(at(makeMigrationsFolder('v2', [INIT, recorded])));

    const replaced = { ...OTHER, when: 1_700_000_000_005 };
    const next = { ...AFTER_BAD, tag: '0002_next', when: 1_700_000_000_020 };
    const result = runMigrations(at(makeMigrationsFolder('v3', [INIT, replaced, next])));

    expect(result).toEqual({
      success: false,
      message: 'It has a migration this version does not have: 0001_add_column.',
    });
  });

  it('records the name of every applied migration, also of the ones applied before the table existed', () => {
    migrateWithoutNames(makeMigrationsFolder('old', [INIT]));
    runMigrations(at(makeMigrationsFolder('v2', [INIT, ADD_COLUMN])));

    expect(runMigrations(at(makeMigrationsFolder('empty', [])))).toEqual({
      success: false,
      message: 'It has a migration this version does not have: 0000_init.',
    });
    expect(runMigrations(at(makeMigrationsFolder('v1', [INIT])))).toEqual({
      success: false,
      message: 'It has a migration this version does not have: 0001_add_column.',
    });
  });

  it('names by its date a migration that has no recorded name', () => {
    const dated = { ...ADD_COLUMN, when: new Date(2026, 11, 5, 14, 2).getTime() };
    migrateWithoutNames(makeMigrationsFolder('newer', [INIT, dated]));

    expect(runMigrations(at(makeMigrationsFolder('v1', [INIT])))).toEqual({
      success: false,
      message: 'It has a migration this version does not have: 05.12.2026 14:02.',
    });
  });

  it('fails with the reason when the database file cannot be read', () => {
    fs.writeFileSync(dbPath(), 'not a database at all, just some text that is long enough to have a header');

    const result = runMigrations(at(makeMigrationsFolder('v1', [INIT])));

    expect(result).toEqual({ success: false, message: 'This file cannot be read: file is not a database.' });
    expect(fs.readFileSync(dbPath(), 'utf-8')).toMatch(/^not a database/);
  });

  it('creates a new database when the file is missing and snapshots exist', () => {
    runMigrations(at(makeMigrationsFolder('v1', [INIT])));
    runMigrations(at(makeMigrationsFolder('v2', [INIT, ADD_COLUMN])));
    const kept = snapshots();
    fs.rmSync(dbPath());

    const result = runMigrations(at(makeMigrationsFolder('v2', [INIT, ADD_COLUMN])));

    expect(result).toEqual({ success: true, newDatabaseCreated: true, databaseMigrationApplied: true });
    expect(rows()).toEqual([]);
    expect(snapshots()).toEqual(kept);
  });

  it('a failed migration on first run leaves no database file', () => {
    const result = runMigrations(at(makeMigrationsFolder('v1', [INIT, BAD])));

    expect(result.success).toBe(false);
    expect(fs.readdirSync(temp.dir).filter((f) => f.startsWith('data.db'))).toEqual([]);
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
    const folder = path.join(temp.dir, 'older');
    fs.mkdirSync(path.join(folder, 'meta'), { recursive: true });
    fs.writeFileSync(path.join(folder, 'meta/_journal.json'), JSON.stringify({ ...journal, entries }));
    for (const e of entries) fs.copyFileSync(path.join(appFolder, `${e.tag}.sql`), path.join(folder, `${e.tag}.sql`));
    return folder;
  }

  it('a new database has every country, the institution Cash, and the income category Unknown, all preloaded', () => {
    runMigrations(at(appFolder));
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
    runMigrations(at(appFolder));
    const db = new Database(dbPath());
    for (const table of ['investments', 'investments_converted', 'investments_list'])
      expect(db.prepare(`SELECT * FROM ${table}`).all()).toEqual([]);
    db.close();
  });

  it('a new database has the stock prices, the days asked for them, and the status of a stock', () => {
    runMigrations(at(appFolder));
    const db = new Database(dbPath());
    for (const table of ['stock_prices', 'stock_price_syncs'])
      expect(db.prepare(`SELECT * FROM ${table}`).all()).toEqual([]);
    db.prepare(`INSERT INTO stocks (ticker) VALUES ('VT')`).run();
    expect(db.prepare('SELECT ticker, status FROM stocks').all()).toEqual([{ ticker: 'VT', status: 'ok' }]);
    db.close();
  });

  it('a database of the previous version keeps its categories and loses only their type', () => {
    runMigrations(at(appMigrationsUpTo('0008_rate_syncs')));
    const old = new Database(dbPath());
    old
      .prepare(
        "INSERT INTO categories (name, type, mandatory, regular, color) VALUES ('Rent', 'taxes', 1, 0, '#123456')",
      )
      .run();
    old.close();

    expect(runMigrations(at(appFolder)).success).toBe(true);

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

  it('a database of the previous version keeps its taxes and commissions with their converted amounts: other becomes unknown, investment becomes broker; the categories stay', () => {
    runMigrations(at(appMigrationsUpTo('0012_expense_subscription')));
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

    expect(runMigrations(at(appFolder)).success).toBe(true);

    const db = new Database(dbPath());
    expect(db.prepare('SELECT type, investment FROM commissions ORDER BY id').all()).toEqual([
      { type: 'unknown', investment: 0 },
      { type: 'broker', investment: 1 },
      { type: 'atm', investment: 0 },
    ]);
    expect(db.prepare('SELECT type FROM taxes ORDER BY id').all()).toEqual([{ type: 'unknown' }, { type: 'social' }]);
    expect(db.prepare("SELECT name FROM categories WHERE name = 'Rent'").get()).toEqual({ name: 'Rent' });
    // The converted amounts stay.
    for (const table of ['commissions', 'taxes'])
      expect(db.prepare(`SELECT source_id, amount FROM ${table}_converted`).all()).toEqual([
        { source_id: 1, amount: 1.1 },
      ]);
    db.close();
  });

  it('a database of the previous version gets a stock per ticker of its dividends, and every dividend points at its stock', () => {
    runMigrations(at(appMigrationsUpTo('0015_dividend_category')));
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

    expect(runMigrations(at(appFolder)).success).toBe(true);

    const db = new Database(dbPath());
    expect(db.prepare('SELECT ticker, asset_class, currency FROM stocks ORDER BY ticker').all()).toEqual([
      { ticker: 'AAPL', asset_class: null, currency: null },
      { ticker: 'VT', asset_class: null, currency: null },
    ]);
    expect(
      db
        .prepare(
          'SELECT d.date, s.ticker, d.broker_id, d.description FROM dividends d JOIN stocks s ON s.id = d.stock_id ORDER BY d.id',
        )
        .all(),
    ).toEqual([
      { date: '2025-01-01', ticker: 'VT', broker_id: 1, description: 'Q' },
      { date: '2025-02-01', ticker: 'AAPL', broker_id: 1, description: 'Q' },
      { date: '2025-03-01', ticker: 'VT', broker_id: 1, description: 'Q' },
    ]);
    const columns = (db.prepare('PRAGMA table_info(dividends)').all() as { name: string }[]).map((c) => c.name);
    expect(columns).not.toContain('stock');
    expect(columns).not.toContain('category_id');
    // The converted amounts stay.
    expect(db.prepare('SELECT source_id, amount FROM dividends_converted').all()).toEqual([
      { source_id: 1, amount: 5.5 },
    ]);
    db.close();
  });

  it('the migration adds account_number, iban, cards, and the card of a format, and removes type, last_four, and account_identifiers', () => {
    runMigrations(at(appMigrationsUpTo('0036_statement_time_zones')));

    expect(runMigrations(at(appFolder)).success).toBe(true);

    const db = new Database(dbPath());
    const columnsOf = (table: string) =>
      (db.prepare(`PRAGMA table_info(${table})`).all() as { name: string }[]).map((c) => c.name);
    expect(columnsOf('accounts')).toEqual(expect.arrayContaining(['account_number', 'iban']));
    expect(columnsOf('accounts')).not.toEqual(expect.arrayContaining(['type']));
    expect(columnsOf('accounts')).not.toEqual(expect.arrayContaining(['last_four']));
    expect(columnsOf('cards')).toEqual(
      expect.arrayContaining(['account_id', 'name', 'currency', 'last_four', 'status']),
    );
    expect(columnsOf('account_identifiers')).toEqual([]);
    expect(columnsOf('statement_formats')).toContain('card_id');
    for (const view of ['balances_list', 'transactions_list'])
      expect(columnsOf(view)).toEqual(expect.arrayContaining(['account_number', 'iban']));
    db.close();
  });

  it('the migration adds transaction_id to the six tables and ignored_at to transactions', () => {
    runMigrations(at(appMigrationsUpTo('0032_statement_formats')));

    expect(runMigrations(at(appFolder)).success).toBe(true);

    const db = new Database(dbPath());
    const columnsOf = (table: string) =>
      (db.prepare(`PRAGMA table_info(${table})`).all() as { name: string }[]).map((c) => c.name);
    for (const table of ['expenses', 'incomes', 'taxes', 'commissions', 'dividends', 'transfer_sides'])
      expect(columnsOf(table)).toContain('transaction_id');
    expect(columnsOf('transactions')).toContain('ignored_at');
    expect(db.prepare('SELECT * FROM transaction_records').all()).toEqual([]);
    expect(columnsOf('transactions_list')).toEqual(
      expect.arrayContaining(['records', 'linked_amount', 'status', 'status_at']),
    );
    db.close();
  });

  it('the migration removes price and adds transaction_id on both tables, and keeps the amounts', () => {
    runMigrations(at(appMigrationsUpTo('0033_transaction_links')));
    const old = new Database(dbPath());
    old
      .prepare("INSERT INTO institutions (id, name, kind) VALUES (1, 'IBKR', 'broker'), (2, 'Kraken', 'exchange')")
      .run();
    old.prepare("INSERT INTO stocks (id, ticker) VALUES (1, 'VT')").run();
    old.prepare("INSERT INTO crypto_currencies (id, code, name) VALUES (1, 'BTC', 'Bitcoin')").run();
    old
      .prepare(
        "INSERT INTO investments (id, date, original_amount, original_currency, broker_id, stock_id, operation, quantity, price) VALUES (1, '2026-03-10', 1711.44, 'USD', 1, 1, 'buy', 12, 142.62)",
      )
      .run();
    old
      .prepare(
        "INSERT INTO crypto_investments (id, date, original_amount, original_currency, exchange_id, asset_id, operation, quantity, price) VALUES (1, '2026-03-10', 90, 'USD', 2, 1, 'buy', 0.001, 90000)",
      )
      .run();
    old.close();

    expect(runMigrations(at(appFolder)).success).toBe(true);

    const db = new Database(dbPath());
    const columnsOf = (table: string) =>
      (db.prepare(`PRAGMA table_info(${table})`).all() as { name: string }[]).map((c) => c.name);
    for (const table of ['investments', 'crypto_investments']) {
      expect(columnsOf(table)).toContain('transaction_id');
      expect(columnsOf(table)).not.toContain('price');
    }
    expect(db.prepare('SELECT original_amount, transaction_id FROM investments').all()).toEqual([
      { original_amount: 1711.44, transaction_id: null },
    ]);
    expect(db.prepare('SELECT original_amount, transaction_id FROM crypto_investments').all()).toEqual([
      { original_amount: 90, transaction_id: null },
    ]);
    db.close();
  });

  it('the migration gives stored linked taxes the base of their records, and the others unknown', () => {
    runMigrations(at(appMigrationsUpTo('0034_investment_amounts')));
    const old = new Database(dbPath());
    // The base comes from the column of the link alone: the records are left out.
    old.pragma('foreign_keys = OFF');
    const insert = old.prepare(
      `INSERT INTO taxes (id, date, original_amount, original_currency, withheld, income_id, transfer_id,
        investment_id, crypto_investment_id, dividend_id) VALUES (?, '2026-03-10', 1, 'EUR', 1, ?, ?, ?, ?, ?)`,
    );
    insert.run(1, 1, null, null, null, null);
    insert.run(2, null, 1, null, null, null);
    insert.run(3, null, null, 1, null, null);
    insert.run(4, null, null, null, 1, null);
    insert.run(5, null, null, null, null, 1);
    insert.run(6, null, null, null, null, null);
    old.close();

    expect(runMigrations(at(appFolder)).success).toBe(true);

    const db = new Database(dbPath());
    expect(db.prepare('SELECT id, base FROM taxes ORDER BY id').all()).toEqual([
      { id: 1, base: 'incomes' },
      { id: 2, base: 'unknown' },
      { id: 3, base: 'investments' },
      { id: 4, base: 'investments' },
      { id: 5, base: 'dividends' },
      { id: 6, base: 'unknown' },
    ]);
    const columnsOf = (table: string) =>
      (db.prepare(`PRAGMA table_info(${table})`).all() as { name: string }[]).map((c) => c.name);
    expect(columnsOf('taxes_list')).toContain('base');
    db.close();
  });

  it('the migration fills time_zones, with UTC and Europe/Prague of Czechia', () => {
    runMigrations(at(appFolder));
    const db = new Database(dbPath());
    const zones = db.prepare('SELECT name, country_code, origin FROM time_zones').all();
    expect(zones).toContainEqual({ name: 'UTC', country_code: null, origin: 'preloaded' });
    expect(zones).toContainEqual({ name: 'Europe/Prague', country_code: 'CZ', origin: 'preloaded' });
    expect(zones).toHaveLength(419);
    db.close();
  });

  it('the migration gives stored formats UTC', () => {
    runMigrations(at(appMigrationsUpTo('0033_transaction_links')));
    const old = new Database(dbPath());
    old.prepare("INSERT INTO institutions (id, name, kind) VALUES (1, 'Northbank', 'bank')").run();
    old
      .prepare("INSERT INTO statement_formats (name, institution_id, header, steps) VALUES ('Card', 1, '[]', '[]')")
      .run();
    old.close();

    expect(runMigrations(at(appFolder)).success).toBe(true);

    const db = new Database(dbPath());
    expect(db.prepare('SELECT name, time_zone FROM statement_formats').all()).toEqual([
      { name: 'Card', time_zone: 'UTC' },
    ]);
    db.close();
  });

  it('the migration creates the three tables and leaves stored transactions without candidates', () => {
    runMigrations(at(appMigrationsUpTo('0037_accounts_and_cards')));
    const old = new Database(dbPath());
    old.prepare("INSERT INTO institutions (id, name, kind) VALUES (1, 'Northbank', 'bank')").run();
    old.prepare("INSERT INTO accounts (id, institution_id, name) VALUES (1, 1, 'Card')").run();
    old
      .prepare(
        "INSERT INTO transactions (date, bank_date, original_amount, original_currency, account_id) VALUES ('2026-03-10', '2026-03-10', 0, 'EUR', 1)",
      )
      .run();
    old.close();

    expect(runMigrations(at(appMigrationsUpTo('0039_classification_rules'))).success).toBe(true);

    const db = new Database(dbPath());
    const columnsOf = (table: string) =>
      (db.prepare(`PRAGMA table_info(${table})`).all() as { name: string }[]).map((c) => c.name);
    expect(columnsOf('rules')).toEqual(expect.arrayContaining(['name', 'enabled', 'level']));
    expect(columnsOf('rule_results')).toEqual(expect.arrayContaining(['rule_id', 'position', 'action', 'table']));
    expect(columnsOf('rule_conditions')).toEqual(
      expect.arrayContaining(['rule_id', 'position', 'field', 'operator', 'values']),
    );
    expect(columnsOf('proposal_candidates')).toEqual(expect.arrayContaining(['transaction_id', 'rule_id']));
    db.close();
  });

  it('the migration orders stored transactions, so a restored database lists them all', () => {
    runMigrations(at(appMigrationsUpTo('0039_classification_rules')));
    const old = new Database(dbPath());
    old.prepare("INSERT INTO institutions (id, name, kind) VALUES (1, 'Northbank', 'bank')").run();
    old.prepare("INSERT INTO accounts (id, institution_id, name) VALUES (1, 1, 'Card')").run();
    const insert = old.prepare(
      "INSERT INTO transactions (id, date, bank_date, original_amount, original_currency, account_id) VALUES (?, ?, ?, -1, 'EUR', 1)",
    );
    insert.run(1, '2026-03-12', '2026-03-12');
    insert.run(2, '2026-03-10', '2026-03-10');
    insert.run(3, '2026-03-11', '2026-03-11');
    old.close();

    expect(runMigrations(at(appFolder)).success).toBe(true);

    const db = new Database(dbPath());
    expect(db.prepare('SELECT DISTINCT id, sequence FROM transactions_list ORDER BY sequence').all()).toEqual([
      { id: 2, sequence: 1 },
      { id: 3, sequence: 2 },
      { id: 1, sequence: 3 },
    ]);
    db.close();
  });

  it('a database of the version before gets the seven built-in rules, and its rules, candidates, and statement rows stay', () => {
    runMigrations(at(appMigrationsUpTo('0040_bank_dates')));
    const old = new Database(dbPath());
    for (const statement of [
      "INSERT INTO institutions (id, name, kind) VALUES (1, 'Northbank', 'bank')",
      "INSERT INTO accounts (id, institution_id, name) VALUES (1, 1, 'Card')",
      "INSERT INTO transactions (id, date, original_amount, original_currency, account_id) VALUES (1, '2026-03-10', -5, 'EUR', 1)",
      'INSERT INTO transaction_order (transaction_id, sequence) VALUES (1, 1)',
      "INSERT INTO statement_imports (id, file_name, institution_id) VALUES (1, 'march.csv', 1)",
      "INSERT INTO statements (id, import_id, account_id, period_from, period_to) VALUES (1, 1, 1, '2026-03-01', '2026-03-31')",
      "INSERT INTO statement_transactions (statement_id, transaction_id, operation) VALUES (1, 1, 'created')",
      "INSERT INTO rules (id, name, level, priority) VALUES (1, 'Coffee', 'sure', 10)",
      "INSERT INTO rule_conditions (rule_id, position, field, operator, \"values\") VALUES (1, 0, 'amount', 'equals', '[-5]')",
      "INSERT INTO rule_results (rule_id, position, action) VALUES (1, 0, 'ignore')",
      'INSERT INTO proposal_candidates (transaction_id, rule_id) VALUES (1, 1)',
    ])
      old.prepare(statement).run();
    old.close();

    expect(runMigrations(at(appFolder)).success).toBe(true);

    const db = new Database(dbPath());
    expect(db.prepare('SELECT id, name, kind, enabled, priority FROM rules ORDER BY id').all()).toEqual([
      { id: 1, name: 'Coffee', kind: 'custom', enabled: 1, priority: 10 },
      { id: 2, name: 'Opposite side of transfer', kind: 'transfer', enabled: 1, priority: 80 },
      { id: 3, name: 'Refund of operation', kind: 'refund', enabled: 1, priority: 70 },
      { id: 4, name: 'Commission of transaction', kind: 'commission', enabled: 1, priority: 80 },
      { id: 5, name: 'Tax withheld of income', kind: 'tax', enabled: 1, priority: 80 },
      { id: 6, name: 'Opposite side of cash transfer', kind: 'cash', enabled: 1, priority: 80 },
      { id: 7, name: 'Vacations', kind: 'vacation', enabled: 1, priority: 0 },
      { id: 8, name: 'Debt repayment', kind: 'debt', enabled: 1, priority: -1 },
    ]);
    expect(
      db
        .prepare('SELECT transaction_id, rule_id, target_transaction_id, level, same_row FROM proposal_candidates')
        .all(),
    ).toEqual([{ transaction_id: 1, rule_id: 1, target_transaction_id: null, level: null, same_row: 0 }]);
    expect(db.prepare('SELECT transaction_id, operation, "row" FROM statement_transactions').all()).toEqual([
      { transaction_id: 1, operation: 'created', row: null },
    ]);
    expect(db.prepare('SELECT DISTINCT proposal_label, proposal_level FROM transactions_list').all()).toEqual([
      { proposal_label: 'Ignore', proposal_level: 'sure' },
    ]);
    db.close();
  });
});
