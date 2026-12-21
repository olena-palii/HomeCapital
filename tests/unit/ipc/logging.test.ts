import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { initLog } from '@logger';
import { unwrap } from '../helpers';
import { newIpc } from './helpers';

let dir: string;

const logLinesOfThisLaunchWithoutTimestamp = () =>
  fs
    .readdirSync(dir)
    .flatMap((f) => fs.readFileSync(path.join(dir, f), 'utf8').split('\n'))
    .filter(Boolean)
    .map((line) => line.replace(/^\[[^\]]+\] /, ''));

beforeEach(() => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), 'gc-ipc-log-'));
  initLog(dir);
  vi.spyOn(console, 'error').mockImplementation(() => {});
});
afterEach(() => {
  vi.restoreAllMocks();
  fs.rmSync(dir, { recursive: true, force: true });
});

describe('IPC logging', () => {
  it('logs a user action with its arguments and result', async () => {
    await newIpc().call('categories:create', { name: 'Food' });
    expect(logLinesOfThisLaunchWithoutTimestamp()).toEqual(['[INFO] categories:create args=[{"name":"Food"}] -> id=1']);
  });

  it('logs a CSV save with the file name and the row count, never the cells', async () => {
    await newIpc().call('files:saveCsv', 'categories-2026-11-20.csv', [['Name'], ['Secret'], ['Food']]);
    expect(logLinesOfThisLaunchWithoutTimestamp()).toEqual([
      '[INFO] files:saveCsv args=name="categories-2026-11-20.csv" rows=2 -> ok',
    ]);
  });

  it('logs a PNG save with the file name and the size of the image, never the image', async () => {
    await newIpc().call(
      'files:savePng',
      'expenses-pie-chart-2025-EUR.png',
      `data:image/png;base64,${'A'.repeat(4000)}`,
    );
    expect(logLinesOfThisLaunchWithoutTimestamp()).toEqual([
      '[INFO] files:savePng args=name="expenses-pie-chart-2025-EUR.png" chars=4022 -> ok',
    ]);
  });

  it('does not log a successful read', async () => {
    await newIpc().call('categories:list', { search: 'F' });
    expect(logLinesOfThisLaunchWithoutTimestamp()).toEqual([]);
  });

  it('does not log a failed Result of a read', async () => {
    const res = await newIpc().call('expenseReports:summary', {
      from: '2026-01-01',
      to: '2026-01-31',
      currency: 'GBP',
    });
    expect(res).toMatchObject({ ok: false });
    expect(logLinesOfThisLaunchWithoutTimestamp()).toEqual([]);
  });

  it.each([
    ['a read', 'categories:list', [{ search: 'F' }], '[{"search":"F"}]'],
    ['an action', 'categories:create', [{ name: 'Food' }], '[{"name":"Food"}]'],
  ])('logs an error thrown by %s, with the arguments', async (_kind, channel, args, json) => {
    const ipc = newIpc();
    ipc.closeDb();
    await ipc.call(channel, ...args).catch(() => undefined);
    expect(logLinesOfThisLaunchWithoutTimestamp()[0]).toMatch(
      `[ERROR] ${channel} failed args=${json}: TypeError: The database connection is not open`,
    );
  });

  it('logs an error of statementAmounts called without a step, with no step in its arguments', async () => {
    await newIpc()
      .call('transactions:statementAmounts')
      .catch(() => undefined);
    expect(logLinesOfThisLaunchWithoutTimestamp()[0]).toMatch(
      /^\[ERROR\] transactions:statementAmounts failed args=steps=\[\] options=\{\}: TypeError/,
    );
  });

  it('logs a statement import with its step names, its counts, and no dates or amounts read', async () => {
    const ipc = newIpc();
    const file = [
      ['date', 'account_number', 'original_amount', 'original_currency'],
      ['2026-03-01', '**** 9999', '-5', 'EUR'],
    ];
    const bank = unwrap(ipc.services.institutions.create({ name: 'Monobank', kind: 'bank' }));
    unwrap(ipc.services.accounts.create({ institution_id: bank.id, name: 'Main', account_number: '26209999' }));
    const options = { institution_id: bank.id, file_name: 'mono.csv', file_rows: file };
    const steps = [{ name: 'Cards', rows: file, columns: Object.fromEntries(file[0].map((h) => [h, h])) }];
    await ipc.call('transactions:statementDates', steps);
    await ipc.call('transactions:statementAmounts', steps[0]);
    await ipc.call('transactions:importStatement', steps, options);
    const lines = logLinesOfThisLaunchWithoutTimestamp().filter((l) => l.includes('transactions:'));
    expect(lines).toHaveLength(1);
    expect(lines[0]).toMatch(
      /^\[INFO\] transactions:importStatement args=steps=\[\{"name":"Cards","rows":1,"header":\["date",/,
    );
    expect(lines[0]).toContain('imported=1');
    expect(lines[0]).toContain('"file_rows":1');
    expect(lines[0]).not.toContain('9999');
  });

  it('logs an id selection as the number of ids', async () => {
    const ipc = newIpc();
    const ids = ['A', 'B', 'C'].map((name) => unwrap(ipc.services.categories.create({ name })).id);
    await ipc.call('categories:batchUpdate', ids, { mandatory: true });
    await ipc.call('categories:batchDelete', ids);
    expect(logLinesOfThisLaunchWithoutTimestamp()).toEqual([
      '[INFO] categories:batchUpdate args=ids=3 patch={"mandatory":true} -> updated=3',
      expect.stringMatching(/^\[INFO\] categories:batchDelete args=ids=3 -> /),
    ]);
  });

  it.each([
    ['Result', 'categories:create', [{}]],
    ['Status', 'currencies:favorite', [9999]],
  ])('logs a failed %s as its issue messages', async (_kind, channel, args) => {
    const res = (await newIpc().call(channel, ...args)) as { ok: false; issues: { message: string }[] };
    expect(res.ok).toBe(false);
    expect(logLinesOfThisLaunchWithoutTimestamp()).toEqual([
      `[INFO] ${channel} args=${JSON.stringify(args)} -> issues=${res.issues.map((i) => i.message).join('; ')}`,
    ]);
  });

  it('logs a result object as its top-level numbers and array lengths', async () => {
    const ipc = newIpc();
    const food = unwrap(ipc.services.categories.create({ name: 'Food' }));
    await ipc.call('categories:batchDelete', [food.id]);
    expect(
      logLinesOfThisLaunchWithoutTimestamp()
        .filter((l) => l.includes('categories:'))
        .map((l) => l.split(' -> ')[1]),
    ).toEqual(['deleted=1 failed=0 errors=0']);
  });

  it('logs a successful Status without data as ok', async () => {
    const ipc = newIpc();
    const gbp = ipc.services.currencies.list({ search: 'GBP' }).items[0];
    await ipc.call('currencies:favorite', gbp.id);
    const logsOfTheSyncTheCallStarts = (line: string) => line.includes('Rates sync');
    expect(logLinesOfThisLaunchWithoutTimestamp().filter((line) => !logsOfTheSyncTheCallStarts(line))).toEqual([
      `[INFO] currencies:favorite args=[${gbp.id}] -> ok`,
    ]);
  });

  it('logs export as a user action, with the number of rows of the file', async () => {
    const ipc = newIpc();
    ipc.services.categories.create({ name: 'Food' });
    await ipc.call('categories:export', {}, ['name']);
    expect(logLinesOfThisLaunchWithoutTimestamp()).toEqual(['[INFO] categories:export args=[{},["name"]] -> rows=2']);
  });
});

describe('IPC logging of bank tokens', () => {
  it('logs check and changeToken of a bank connection without the token', async () => {
    const ipc = newIpc();

    await ipc.call('bankConnections:check', 'monobank', 'secret-token-1');
    await ipc.call('bankConnections:changeToken', 7, 'secret-token-2');

    const lines = logLinesOfThisLaunchWithoutTimestamp();
    expect(lines).toEqual([
      expect.stringMatching(/^\[INFO\] bankConnections:check args="monobank" token=<given> -> /),
      expect.stringMatching(/^\[INFO\] bankConnections:changeToken args=7 token=<given> -> /),
    ]);
    expect(lines.join('\n')).not.toContain('secret-token');
  });

  it('logs a failed call with a token without it', async () => {
    const ipc = newIpc();
    ipc.closeDb();

    await ipc.call('bankConnections:changeToken', 7, 'secret-token').catch(() => undefined);

    expect(logLinesOfThisLaunchWithoutTimestamp().join('\n')).not.toContain('secret-token');
  });
});
