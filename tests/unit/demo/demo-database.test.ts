import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { openDb, runMigrations } from '@db';
import { createServices } from '@services';
import type { Services } from '@services';
import type { DrizzleDB } from '@db';
import type { FetchedClose } from '@services/clients/stocks/client';
import { log } from '@logger';
import { FakeRatesClient } from '../rates/helpers';
import { DemoDatabase, demoChannels } from '../../../electron/demo/demo-database';
import { SettingsFile } from '../../../electron/settings-file';
import { tempFolder } from '../db/files';
import { SEED_DIR, TODAY, servicesOn } from './helpers';

const temp = tempFolder();
const MIGRATIONS = path.join(process.cwd(), 'electron/db/migrations');

/**
 * A demo generated once for the file, as Open Demo makes it. Generating takes seconds, so the tests that need a demo
 * which is already there copy this one; the tests of generating still generate their own.
 */
let generated = '';

beforeAll(() => {
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'gc-demo-'));
  new DemoDatabase({
    folder,
    migrationsFolder: MIGRATIONS,
    seedDir: SEED_DIR,
    settings: new SettingsFile(path.join(folder, 'settings.json'), 'demo'),
    services: (db) => servicesOn(db),
    today: () => TODAY,
    switchTo: () => undefined,
  }).open();
  generated = path.join(folder, 'demo.db');
}, 120_000);

afterAll(() => {
  if (generated) fs.rmSync(path.dirname(generated), { recursive: true, force: true });
});

/**
 * The folder of an app with its own database, which has one category of its own, and the demo of a start of the
 * app: `switched` is every file the app was put on.
 */
function setup(servicesOf: (db: DrizzleDB) => Services = (opened) => servicesOn(opened)) {
  const own = path.join(temp.dir, 'data.db');
  runMigrations({ dbPath: own, migrationsFolder: MIGRATIONS, snapshotsFolder: temp.snapshotsFolder() });
  const db = openDb(own);
  servicesOn(db).categories.create({ name: 'My own category' });
  db.close();
  const switched: string[] = [];
  const start = () =>
    new DemoDatabase({
      folder: temp.dir,
      migrationsFolder: MIGRATIONS,
      seedDir: SEED_DIR,
      settings: new SettingsFile(path.join(temp.dir, 'settings.json'), 'demo'),
      services: servicesOf,
      today: () => TODAY,
      switchTo: (file) => switched.push(file),
    });
  const hash = (file: string) => crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex');
  /** The transactions and the categories named by a user of a database file. */
  const contentOf = (file: string) => {
    const opened = openDb(file);
    const services = servicesOn(opened);
    const content = {
      transactions: services.transactions.list({ size: 1 }).total,
      own: services.categories.choices().some((c) => c.name === 'My own category'),
    };
    opened.close();
    return content;
  };
  const demo = path.join(temp.dir, 'demo.db');
  /** Puts the demo generated for the file in place, so Open Demo opens it instead of generating. */
  const existing = () => fs.copyFileSync(generated, demo);
  return { own, demo, switched, start, hash, contentOf, existing };
}

describe('DemoDatabase', () => {
  it('Open Demo generates demo.db when it is missing and opens it as it is when it exists, never writing the own database', () => {
    const { own, demo, switched, start, hash, contentOf } = setup();
    const before = hash(own);

    expect(start().open()).toEqual({ ok: true, data: undefined });
    const generated = hash(demo);
    expect(start().open().ok).toBe(true);

    expect(switched).toEqual([demo, demo]);
    expect(hash(demo)).toBe(generated);
    expect(hash(own)).toBe(before);
    expect(contentOf(demo)).toMatchObject({ own: false });
    expect(contentOf(demo).transactions).toBeGreaterThan(1000);
  }, 120_000);

  it('says whether Open Demo generates: without demo.db or with a broken one, and not with one that opens', () => {
    const { demo, start, existing } = setup();

    expect(start().willGenerate()).toBe(true);
    fs.writeFileSync(demo, 'not a database');
    expect(start().willGenerate()).toBe(true);
    existing();
    start().open();
    expect(start().willGenerate()).toBe(false);
  }, 120_000);

  it('a demo that cannot be opened is deleted and generated again', () => {
    const { demo, switched, start, contentOf } = setup();
    fs.writeFileSync(demo, 'not a database');

    expect(start().open().ok).toBe(true);

    expect(switched).toEqual([demo]);
    expect(contentOf(demo).transactions).toBeGreaterThan(1000);
  }, 120_000);

  it('Open My Data switches back and keeps demo.db, and the app starts on the database it was on', () => {
    const { own, demo, switched, start, existing } = setup();
    existing();
    const app = start();

    expect(app.isOpen()).toBe(false);
    app.open();
    expect(start().isOpen()).toBe(true);
    expect(start().path()).toBe(demo);
    app.openOwn();

    expect(switched).toEqual([demo, own]);
    expect(fs.existsSync(demo)).toBe(true);
    expect(start().isOpen()).toBe(false);
    expect(start().path()).toBe(own);
  }, 120_000);

  it('Remove Demo deletes demo.db and switches to the own database', () => {
    const { own, demo, switched, start, contentOf, existing } = setup();
    existing();
    const app = start();
    app.open();

    expect(app.remove()).toEqual({ ok: true, data: undefined });

    expect(switched).toEqual([demo, own]);
    expect(fs.existsSync(demo)).toBe(false);
    expect(start().isOpen()).toBe(false);
    expect(contentOf(own)).toEqual({ transactions: 0, own: true });
  }, 120_000);

  it('the downloads the generation started end without an error once the generating connection is closed', async () => {
    const errors = vi.spyOn(log, 'error');
    let answer: (value: { currency: string; closes: FetchedClose[] }) => void = () => undefined;
    let asked = 0;
    const prices = {
      fetchCloses: () => {
        asked++;
        return new Promise<{ currency: string; closes: FetchedClose[] }>((resolve) => {
          answer = resolve;
        });
      },
    };
    const { start } = setup((opened) =>
      createServices(
        opened,
        new FakeRatesClient(() => undefined),
        () => new Date(`${TODAY}T12:00:00`),
        undefined,
        undefined,
        prices,
      ),
    );

    expect(start().open().ok).toBe(true);
    expect(asked).toBeGreaterThan(0);
    answer({ currency: 'USD', closes: [{ date: '2026-12-15', close: 100 }] });
    await new Promise((resolve) => setTimeout(resolve, 50));

    expect(errors).not.toHaveBeenCalled();
  }, 120_000);

  it('offers the welcome question only on the launch that created the own database, until it is answered', async () => {
    const { start, existing } = setup();
    existing();
    const welcome = (demo: DemoDatabase) => demoChannels(demo).state().welcome;

    const existed = start();
    existed.launched(false);
    expect(welcome(existed)).toBe(false);

    const created = start();
    created.launched(true);
    expect(welcome(created)).toBe(true);
    demoChannels(created).dismissWelcome();
    expect(welcome(created)).toBe(false);

    const opened = start();
    opened.launched(true);
    await demoChannels(opened).open();
    expect(welcome(opened)).toBe(false);
    expect(demoChannels(opened).state().open).toBe(true);
  }, 120_000);

  it('logs every switch, so the log tells which database the app is on whatever opened it', () => {
    const { own, demo, start, existing } = setup();
    existing();
    const info = vi.spyOn(log, 'info');
    const app = start();

    app.open();
    app.openOwn();
    app.open();

    const switches = info.mock.calls.map(([line]) => String(line)).filter((line) => line.startsWith('Switched'));
    expect(switches).toEqual([
      `Switched to the demo: ${demo}`,
      `Switched to the own data: ${own}`,
      `Switched to the demo: ${demo}`,
    ]);
  }, 120_000);
});
