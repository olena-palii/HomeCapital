import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { initLog, log } from '@logger';

let dir: string;

/** Contents of every log file in the folder, in name order. */
const readLogs = () =>
  fs
    .readdirSync(dir)
    .sort()
    .map((f) => fs.readFileSync(path.join(dir, f), 'utf8'));

beforeEach(() => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), 'gc-log-'));
  initLog(dir);
  vi.spyOn(console, 'error').mockImplementation(() => {});
});
afterEach(() => {
  vi.restoreAllMocks();
  fs.rmSync(dir, { recursive: true, force: true });
});

describe('log', () => {
  it("info writes a timestamped INFO line to this launch's file", () => {
    log.info('App started');
    expect(readLogs()).toEqual([
      expect.stringMatching(/^\[\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}\.\d{3}\] \[INFO\] App started\n$/),
    ]);
  });

  it('warn and error write WARN and ERROR lines', () => {
    log.warn('Request failed');
    log.error('Seed failed');
    const [text] = readLogs();
    expect(text).toMatch(/\] \[WARN\] Request failed\n.*\] \[ERROR\] Seed failed\n$/);
  });

  it('error with an Error appends its stack', () => {
    const err = new Error('disk full');
    log.error('Seed rates.csv failed', err);
    const [text] = readLogs();
    expect(text).toMatch(/\[ERROR\] Seed rates\.csv failed: Error: disk full\n\s+at /);
    expect(text.endsWith(`${err.stack}\n`)).toBe(true);
  });

  it('error with a non-Error value appends it as text', () => {
    log.error('Unhandled rejection', 'socket closed');
    expect(readLogs()[0]).toMatch(/\[ERROR\] Unhandled rejection: socket closed\n$/);
  });

  it('log calls do not throw when the folder was removed after initLog', () => {
    fs.rmSync(dir, { recursive: true, force: true });
    expect(() => {
      log.info('lost');
      log.error('lost');
    }).not.toThrow();
  });

  it('error also prints the line to the console; info and warn do not', () => {
    const consoleError = vi.mocked(console.error);
    const consoleOther = [vi.spyOn(console, 'warn'), vi.spyOn(console, 'info'), vi.spyOn(console, 'log')];
    log.info('App started');
    log.warn('Request failed');
    log.error('Seed failed');
    for (const spy of consoleOther) expect(spy).not.toHaveBeenCalled();
    expect(consoleError).toHaveBeenCalledTimes(1);
    expect(consoleError).toHaveBeenCalledWith(expect.stringMatching(/\[ERROR\] Seed failed$/));
  });
});

describe('initLog', () => {
  it('names the launch file main-YYYY-MM-DD-HH-mm-ss.log', () => {
    log.info('App started');
    expect(fs.readdirSync(dir)).toEqual([expect.stringMatching(/^main-\d{4}-\d{2}-\d{2}-\d{2}-\d{2}-\d{2}\.log$/)]);
  });

  it('creates a missing folder', () => {
    const nested = path.join(dir, 'logs', 'nested');
    initLog(nested);
    log.info('App started');
    expect(fs.readdirSync(nested)).toHaveLength(1);
  });

  it('keeps the 30 newest log files, counting the new one', () => {
    const old = Array.from({ length: 31 }, (_, i) => `main-2020-01-${String(i + 1).padStart(2, '0')}-00-00-00.log`);
    for (const name of old) fs.writeFileSync(path.join(dir, name), '');
    initLog(dir);
    log.info('App started');
    const files = fs.readdirSync(dir).sort();
    expect(files).toHaveLength(30);
    expect(files.slice(0, 29)).toEqual(old.slice(2));
  });

  it('never removes files that are not log files', () => {
    const others = ['data.db', 'notes.txt', 'main.log', 'renderer-2020-01-01-00-00-00.log'];
    for (const name of others) fs.writeFileSync(path.join(dir, name), '');
    for (let i = 1; i <= 31; i++)
      fs.writeFileSync(path.join(dir, `main-2020-01-${String(i).padStart(2, '0')}-00-00-00.log`), '');
    initLog(dir);
    expect(fs.readdirSync(dir)).toEqual(expect.arrayContaining(others));
  });
});

describe('before initLog', () => {
  it('log calls write nothing and do not throw', async () => {
    vi.resetModules();
    const fresh = await import('@logger');
    expect(() => {
      fresh.log.info('lost');
      fresh.log.warn('lost');
      fresh.log.error('lost', new Error('lost'));
    }).not.toThrow();
    expect(console.error).not.toHaveBeenCalled();
    expect(fs.readdirSync(dir)).toEqual([]);
  });
});
