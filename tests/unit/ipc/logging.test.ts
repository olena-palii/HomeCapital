import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { initLog } from '@logger';
import { unwrap } from '../helpers';
import { newIpc } from './helpers';

let dir: string;

/** Lines of this launch's log file, without the timestamp. */
const logLines = () =>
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
    expect(logLines()).toEqual(['[INFO] categories:create args=[{"name":"Food"}] -> id=1']);
  });

  it('logs a CSV save with the file name and the row count, never the cells', async () => {
    await newIpc().call('files:saveCsv', 'categories-2026-11-20.csv', [['Name'], ['Secret'], ['Food']]);
    expect(logLines()).toEqual(['[INFO] files:saveCsv args=name="categories-2026-11-20.csv" rows=2 -> ok']);
  });

  it('logs a PNG save with the file name and the size of the image, never the image', async () => {
    await newIpc().call(
      'files:savePng',
      'expenses-pie-chart-2025-EUR.png',
      `data:image/png;base64,${'A'.repeat(4000)}`,
    );
    expect(logLines()).toEqual(['[INFO] files:savePng args=name="expenses-pie-chart-2025-EUR.png" chars=4022 -> ok']);
  });

  it('does not log a successful read', async () => {
    await newIpc().call('categories:list', { search: 'F' });
    expect(logLines()).toEqual([]);
  });

  it('does not log a failed Result of a read', async () => {
    const res = await newIpc().call('expenseReports:summary', {
      from: '2026-01-01',
      to: '2026-01-31',
      currency: 'GBP',
    });
    expect(res).toMatchObject({ ok: false });
    expect(logLines()).toEqual([]);
  });

  it.each([
    ['a read', 'categories:list', [{ search: 'F' }], '[{"search":"F"}]'],
    ['an action', 'categories:create', [{ name: 'Food' }], '[{"name":"Food"}]'],
  ])('logs an error thrown by %s, with the arguments', async (_kind, channel, args, json) => {
    const ipc = newIpc();
    ipc.closeDb();
    await ipc.call(channel, ...args).catch(() => undefined);
    expect(logLines()[0]).toMatch(
      `[ERROR] ${channel} failed args=${json}: TypeError: The database connection is not open`,
    );
  });

  it('logs an error of statementAmounts called without a step, with no step in its arguments', async () => {
    await newIpc()
      .call('transactions:statementAmounts')
      .catch(() => undefined);
    expect(logLines()[0]).toMatch(
      /^\[ERROR\] transactions:statementAmounts failed args=steps=\[\] options=\{\}: TypeError/,
    );
  });

  it('logs import arguments as the row count, the header, and the options, without the cells', async () => {
    await newIpc().call(
      'categories:import',
      [
        ['name', 'type'],
        ['Food', 'expenses'],
        ['Rent', 'expenses'],
      ],
      {
        columns: { type: 'type' },
      },
    );
    const line = logLines().find((l) => l.includes('categories:import')) ?? '';
    expect(line).toMatch(
      /^\[INFO\] categories:import args=rows=2 header=\["name","type"\] options=\{"columns":\{"type":"type"\}\} -> /,
    );
    expect(line).not.toContain('Food');
  });

  it('logs a statement import like an import, with its counts, and no dates or amounts read', async () => {
    const ipc = newIpc();
    const file = [
      ['date', 'account_number', 'original_amount', 'original_currency'],
      ['2026-03-01', '**** 9999', '-5', 'EUR'],
    ];
    const bank = unwrap(ipc.services.institutions.create({ name: 'Monobank', kind: 'bank' }));
    unwrap(ipc.services.accounts.create({ institution_id: bank.id, name: 'Main', account_number: '26209999' }));
    const options = { institution_id: bank.id, file_name: 'mono.csv' };
    const steps = [{ name: 'Cards', rows: file, columns: Object.fromEntries(file[0].map((h) => [h, h])) }];
    await ipc.call('transactions:statementDates', steps);
    await ipc.call('transactions:statementAmounts', steps[0]);
    await ipc.call('transactions:importStatement', steps, options);
    const lines = logLines().filter((l) => l.includes('transactions:'));
    expect(lines).toHaveLength(1);
    expect(lines[0]).toMatch(
      /^\[INFO\] transactions:importStatement args=steps=\[\{"name":"Cards","rows":1,"header":\["date",/,
    );
    expect(lines[0]).toContain('imported=1');
    expect(lines[0]).not.toContain('9999');
  });

  it('logs an id selection as the number of ids', async () => {
    const ipc = newIpc();
    const ids = ['A', 'B', 'C'].map((name) => unwrap(ipc.services.categories.create({ name })).id);
    await ipc.call('categories:batchUpdate', ids, { mandatory: true });
    await ipc.call('categories:batchDelete', ids);
    expect(logLines()).toEqual([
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
    expect(logLines()).toEqual([
      `[INFO] ${channel} args=${JSON.stringify(args)} -> issues=${res.issues.map((i) => i.message).join('; ')}`,
    ]);
  });

  it('logs a result object as its top-level numbers and array lengths', async () => {
    const ipc = newIpc();
    await ipc.call('categories:import', [['name'], ['Food'], ['Food'], ['']]);
    const ids = ipc.services.categories.list().items.map((r) => r.id);
    await ipc.call('categories:batchDelete', ids);
    expect(
      logLines()
        .filter((l) => l.includes('categories:'))
        .map((l) => l.split(' -> ')[1]),
    ).toEqual([
      'imported=1 updated=0 duplicates=1 duplicateRows=2 failed=1 failedRows=2',
      'deleted=1 failed=0 errors=0',
    ]);
  });

  it('logs a successful Status without data as ok', async () => {
    const ipc = newIpc();
    const gbp = ipc.services.currencies.list({ search: 'GBP' }).items[0];
    await ipc.call('currencies:favorite', gbp.id);
    // The sync the call starts logs on its own.
    expect(logLines().filter((line) => !line.includes('Rates sync'))).toEqual([
      `[INFO] currencies:favorite args=[${gbp.id}] -> ok`,
    ]);
  });

  it('logs export as a user action, with the number of rows of the file', async () => {
    const ipc = newIpc();
    ipc.services.categories.create({ name: 'Food' });
    await ipc.call('categories:export', {}, ['name']);
    expect(logLines()).toEqual(['[INFO] categories:export args=[{},["name"]] -> rows=2']);
  });
});
