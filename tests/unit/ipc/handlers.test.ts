import { describe, expect, it } from 'vitest';
import type { ExpenseDto, Result } from '@services';
import { unwrap } from '../helpers';
import { registerHandlers } from '@ipc/handlers';
import fs from 'node:fs';
import path from 'node:path';
import { createBackup, runMigrations } from '@db';
import type { BackupScheduleState } from '@ipc';
import { BackupSchedule, backupChannels, backupFolder } from '../../../electron/backup-schedule';
import { SettingsFile } from '../../../electron/settings-file';
import { INIT, tempFolder } from '../db/files';
import { DemoDatabase, demoChannels } from '../../../electron/demo/demo-database';
import { AppUpdates, updateChannels } from '../../../electron/app-updates';
import { FakeUpdater } from '../app-updates/fake-updater';
import { defaultMcp, newIpc, newServices, noBackups, noDemo, noUpdates } from './helpers';

describe('registerHandlers', () => {
  it('categories:list returns the same result as the service', async () => {
    const ipc = newIpc();
    ipc.services.categories.create({ name: 'Food' });
    expect(await ipc.call('categories:list', { size: 10 })).toEqual(ipc.services.categories.list({ size: 10 }));
  });

  it('returns every channel it registered, so they can be removed', () => {
    const registered: string[] = [];
    const returned = registerHandlers(
      (channel) => registered.push(channel),
      newServices(),
      () => true,
      noBackups(),
      noDemo(),
      noUpdates(),
      defaultMcp(),
    );
    expect(returned).toEqual(registered);
    expect(returned.length).toBeGreaterThan(0);
  });

  it('registers one channel per allowed method, named service:method', () => {
    const crud = [
      'list',
      'create',
      'update',
      'batchUpdate',
      'batchValues',
      'batchDelete',
      'export',
      'describe',
      'filledColumns',
    ];
    expect(newIpc().channels.sort()).toEqual(
      [
        ...crud.map((m) => `categories:${m}`),
        'categories:choices',
        'categories:randomColor',
        'categories:relations',
        ...crud.map((m) => `incomeCategories:${m}`),
        'incomeCategories:choices',
        'incomeCategories:randomColor',
        'incomeCategories:relations',
        'incomeCategories:taxes',
        'incomeCategories:setTaxes',
        ...crud.map((m) => `expenses:${m}`),
        'expenses:originalCurrencies',
        'expenses:options',
        ...crud.map((m) => `incomes:${m}`),
        'incomes:originalCurrencies',
        'incomes:options',
        ...crud.map((m) => `dividends:${m}`),
        'dividends:originalCurrencies',
        'dividends:options',
        ...crud.map((m) => `investments:${m}`),
        'investments:originalCurrencies',
        'investments:options',
        ...crud.map((m) => `taxes:${m}`),
        'taxes:originalCurrencies',
        'taxes:options',
        ...crud.map((m) => `commissions:${m}`),
        'commissions:originalCurrencies',
        'commissions:options',
        ...crud.map((m) => `transfers:${m}`),
        'transfers:originalCurrencies',
        'transfers:options',
        'transfers:candidates',
        'transfers:merge',
        'transfers:split',
        ...['list', 'get', 'create', 'update', 'batchDelete', 'export', 'describe', 'records', 'close', 'reopen'].map(
          (m) => `debts:${m}`,
        ),
        ...['list', 'update', 'batchDelete'].map((m) => `debtRecords:${m}`),
        ...['list', 'defaultCodes', 'favorite', 'unfavorite', 'moveUp', 'moveDown'].map((m) => `currencies:${m}`),
        ...crud.map((m) => `rates:${m}`),
        'rates:currencies',
        'rates:syncStatus',
        'rates:syncAll',
        'rates:resync',
        'rates:summary',
        'years:list',
        ...[
          'summary',
          'monthlySummary',
          'monthlyTimeline',
          'currencyMix',
          'topExpenses',
          'history',
          'categoryHistory',
          'comparison',
        ].map((m) => `expenseReports:${m}`),
        ...[
          'summary',
          'monthlySummary',
          'monthlyTimeline',
          'currencyMix',
          'topIncomes',
          'history',
          'categoryHistory',
        ].map((m) => `incomeReports:${m}`),
        ...[
          'summary',
          'monthlyTimeline',
          'taxesByCountry',
          'bankCommissions',
          'topTaxes',
          'topCommissions',
          'topHiddenFees',
          'history',
          'trends',
        ].map((m) => `taxFeeReports:${m}`),
        ...[
          'summary',
          'holdings',
          'monthlyTimeline',
          'currencyMix',
          'commissions',
          'dividends',
          'history',
          'trends',
          'allTime',
        ].map((m) => `investmentReports:${m}`),
        ...['summary', 'monthlyTimeline', 'history', 'trends'].map((m) => `cashFlowReports:${m}`),
        ...['summary', 'accounts', 'monthlyTimeline', 'runwayScenarios', 'history', 'trends'].map(
          (m) => `capitalReports:${m}`,
        ),
        ...['cashFlow', 'capital'].map((m) => `comparisonReports:${m}`),
        ...['summary', 'monthlyTimeline', 'openDebts', 'closedDebts', 'history', 'trends'].map(
          (m) => `debtReports:${m}`,
        ),
        'bankConnections:state',
        'bankConnections:check',
        'bankConnections:connect',
        'bankConnections:accounts',
        'bankConnections:updateAccounts',
        'bankConnections:changeToken',
        'bankConnections:disconnect',
        'bankConnections:sync',
        'bankConnections:importFrom',
        'files:saveCsv',
        'countries:list',
        'timeZones:choices',
        'timeZones:local',
        ...[
          'list',
          'create',
          'update',
          'batchDelete',
          'export',
          'describe',
          'filledColumns',
          'choices',
          'relations',
        ].map((m) => `institutions:${m}`),
        ...[
          'list',
          'create',
          'update',
          'batchDelete',
          'export',
          'describe',
          'filledColumns',
          'relations',
          'choices',
        ].map((m) => `cryptoCurrencies:${m}`),
        ...[...crud, 'originalCurrencies', 'options'].map((m) => `cryptoInvestments:${m}`),
        ...[...crud, 'choices', 'relations'].map((m) => `accounts:${m}`),
        ...[...crud, 'choices', 'cardsOf'].map((m) => `cards:${m}`),
        ...[...crud, 'choices', 'relations'].map((m) => `stocks:${m}`),
        ...[...crud, 'options', 'syncStatus', 'sync', 'resync'].map((m) => `stockPrices:${m}`),
        ...[...crud, 'originalCurrencies', 'options'].map((m) => `balances:${m}`),
        ...['list', 'export', 'details', 'gaps'].map((m) => `balanceChecks:${m}`),
        ...['of', 'candidates', 'records', 'link', 'unlink', 'counts'].map((m) => `fees:${m}`),
        ...['of', 'candidates', 'link', 'unlink'].map((m) => `refunds:${m}`),
        ...['records', 'defaults', 'create', 'split', 'of'].map((m) => `transactionLinks:${m}`),
        ...[
          'list',
          'get',
          'conditionFields',
          'conditionDraft',
          'similar',
          'create',
          'update',
          'delete',
          'batchDelete',
          'exportFile',
          'importFile',
        ].map((m) => `rules:${m}`),
        ...['of', 'shared', 'approve', 'batchApprove', 'saveRule'].map((m) => `proposals:${m}`),
        ...['undoCounts', 'undo', 'of', 'ruleChoices'].map((m) => `approvals:${m}`),
        'transactionHistory:of',
        ...[
          'list',
          'relations',
          'importStatement',
          'statementDates',
          'statementAmounts',
          'export',
          'batchDelete',
          'describe',
          'filledColumns',
          'options',
          'originalCurrencies',
          'statusCounts',
          'ignore',
          'restore',
        ].map((m) => `transactions:${m}`),
        ...['list', 'get', 'choices', 'relations', 'export', 'updateCoverage', 'undoCounts', 'batchDelete'].map(
          (m) => `statementImports:${m}`,
        ),
        ...['list', 'all', 'get', 'create', 'update', 'batchDelete', 'exportFile', 'importFile'].map(
          (m) => `statementFormats:${m}`,
        ),
        ...['list', 'save', 'download', 'restore', 'delete'].map((m) => `versions:${m}`),
        'files:savePng',
        ...['state', 'update', 'chooseFolder', 'runNow'].map((m) => `backups:${m}`),
        ...['state', 'open', 'openOwn', 'remove', 'dismissWelcome'].map((m) => `demo:${m}`),
        ...['state', 'update'].map((m) => `mcp:${m}`),
        ...['state', 'check', 'setAutomatic', 'install', 'openReleaseNotes'].map((m) => `updates:${m}`),
      ].sort(),
    );
  });

  it('the renderer cannot create, update, or batch update transactions', () => {
    const channels = newIpc().channels;
    for (const method of ['create', 'update', 'batchUpdate', 'import'])
      expect(channels).not.toContain(`transactions:${method}`);
    expect(channels).toContain('transactions:importStatement');
  });

  it('the methods of cards are reached through IPC', async () => {
    const ipc = newIpc();
    const mono = unwrap(ipc.services.institutions.create({ name: 'Monobank', kind: 'bank' }));
    const main = unwrap(ipc.services.accounts.create({ institution_id: mono.id, name: 'Main' }));
    const card = await ipc.call('cards:create', { account_id: main.id, name: 'Black', last_four: '0727' });
    expect(card).toMatchObject({ ok: true, data: { account_id: main.id, last_four: '0727' } });
    expect(await ipc.call('cards:list', {})).toEqual(ipc.services.cards.list({}));
    expect(await ipc.call('cards:choices')).toEqual(ipc.services.cards.choices());
    expect(await ipc.call('cards:cardsOf', main.id)).toEqual(ipc.services.cards.cardsOf(main.id));
  });

  it('countries:list returns the catalog', async () => {
    const ipc = newIpc();
    expect(await ipc.call('countries:list', { search: 'Ukraine' })).toEqual(
      ipc.services.countries.list({ search: 'Ukraine' }),
    );
  });

  it('expenses:create passes the input to the service and returns the created expense', async () => {
    const ipc = newIpc();
    const category = unwrap(ipc.services.categories.create({ name: 'Food' }));
    const input = { date: '2026-03-01', original_amount: 12.5, original_currency: 'EUR', category_id: category.id };
    const res = (await ipc.call('expenses:create', input)) as Result<ExpenseDto>;
    expect(unwrap(res)).toMatchObject(input);
    expect(ipc.services.expenses.get(unwrap(res).id)).toMatchObject(input);
  });

  it('expenses:originalCurrencies returns the original currencies of the expenses', async () => {
    const ipc = newIpc();
    const category = unwrap(ipc.services.categories.create({ name: 'Food' }));
    ipc.services.expenses.create({
      date: '2026-03-01',
      original_amount: 1,
      original_currency: 'CZK',
      category_id: category.id,
    });
    expect(await ipc.call('expenses:originalCurrencies')).toEqual(['CZK']);
  });

  it('categories:choices returns the categories of the Category field, Unknown last', async () => {
    const ipc = newIpc();
    unwrap(ipc.services.categories.create({ name: 'Food' }));
    expect(await ipc.call('categories:choices')).toEqual(ipc.services.categories.choices());
  });

  it('categories:batchDelete deletes the rows of an id selection', async () => {
    const ipc = newIpc();
    const [a, b, c] = ['A', 'B', 'C'].map((name) => unwrap(ipc.services.categories.create({ name })));
    await ipc.call('categories:batchDelete', [a.id, c.id]);
    expect(ipc.services.categories.list().items.map((r) => r.id)).toEqual([b.id]);
  });

  it('returns a failed Result unchanged', async () => {
    const ipc = newIpc();
    expect(await ipc.call('categories:create', {})).toEqual(ipc.services.categories.create({}));
    expect(await ipc.call('categories:create', {})).toMatchObject({ ok: false });
  });

  it('returns a null answer of a service, as approvals:of of a transaction without an approval', async () => {
    const ipc = newIpc();
    expect(await ipc.call('approvals:of', 999)).toBeNull();
  });

  it('rejects a call from an untrusted sender without calling the service', async () => {
    const ipc = newIpc(false);
    await expect(ipc.call('categories:create', { name: 'Food' })).rejects.toThrow('Untrusted IPC sender');
    expect(ipc.services.categories.list().total).toBe(0);
  });

  it('rethrows an error thrown by a service', async () => {
    const ipc = newIpc();
    ipc.closeDb();
    await expect(ipc.call('categories:list')).rejects.toThrow('The database connection is not open');
  });

  it.each(['categories:seed', 'categories:createImported', 'categories:delete', 'expenses:get', 'rates:ensure'])(
    'has no channel for %s',
    async (channel) => {
      await expect(newIpc().call(channel)).rejects.toThrow(`No handler for ${channel}`);
    },
  );
});

describe('the channels of the scheduled backups', () => {
  const temp = tempFolder();

  function backupsIpc(folderDialogAnswer: string | null) {
    const paths = temp.at(temp.migrationsFolder('migrations', [INIT]));
    runMigrations(paths);
    const schedule = new BackupSchedule({
      settings: new SettingsFile(path.join(temp.dir, 'settings.json'), 'backups'),
      create: (destPath) => createBackup(paths.dbPath, destPath),
      version: '0.101.0',
      now: () => new Date(2026, 11, 16, 9, 12),
      files: backupFolder,
    });
    return {
      schedule,
      ipc: newIpc(
        true,
        backupChannels(schedule, () => Promise.resolve(folderDialogAnswer)),
      ),
    };
  }

  it('backups:chooseFolder sets the folder chosen in the dialog, and backups:runNow backs up into it', async () => {
    const folder = path.join(temp.dir, 'backups');
    fs.mkdirSync(folder);
    const { schedule, ipc } = backupsIpc(folder);

    const chosen = unwrap((await ipc.call('backups:chooseFolder')) as Result<BackupScheduleState>);
    expect(chosen.folder).toBe(folder);
    unwrap((await ipc.call('backups:runNow')) as Result<BackupScheduleState>);

    expect(fs.readdirSync(folder)).toEqual(['home-capital-auto-2026-12-16-091200-0.101.0.db']);
    expect(await ipc.call('backups:state')).toEqual(schedule.state());
  });

  it('a cancelled folder dialog changes nothing', async () => {
    const { ipc } = backupsIpc(null);

    expect(unwrap((await ipc.call('backups:chooseFolder')) as Result<BackupScheduleState>).folder).toBeNull();
  });

  it('backups:update passes the patch and returns a refusal unchanged', async () => {
    const { ipc } = backupsIpc(null);

    expect(await ipc.call('backups:update', { enabled: true })).toEqual({
      ok: false,
      issues: [{ message: 'Choose a folder first' }],
    });
  });
});

describe('the channels of Claude MCP', () => {
  const temp = tempFolder();

  it('mcp:state answers the switches and the Claude Desktop config, and mcp:update changes the switches', async () => {
    const ipc = newIpc(true, noBackups(), noDemo(), noUpdates(), defaultMcp(path.join(temp.dir, 'settings.json')));

    expect(await ipc.call('mcp:state')).toEqual({
      access: { rules: 'write', formats: 'write', records: 'read', tables: 'read', reports: 'read' },
      config: JSON.stringify(
        {
          mcpServers: {
            'Home Capital': {
              command: '/Applications/Home Capital.app/Contents/MacOS/Home Capital',
              args: ['/proxy.js', '--socket', '/mcp.sock'],
              env: { ELECTRON_RUN_AS_NODE: '1' },
            },
          },
        },
        null,
        2,
      ),
      config_file: '/claude_desktop_config.json',
    });
    const updated = unwrap((await ipc.call('mcp:update', { rules: 'off' })) as Result<{ access: object }>);
    expect(updated.access).toMatchObject({ rules: 'off' });
  });

  it('mcp:update returns a refusal unchanged', async () => {
    const ipc = newIpc(true, noBackups(), noDemo(), noUpdates(), defaultMcp(path.join(temp.dir, 'other.json')));

    expect(await ipc.call('mcp:update', { reports: 'write' })).toEqual({
      ok: false,
      issues: [{ field: 'reports', message: 'Reports can be off or read' }],
    });
  });

  it('the channels of Claude MCP refuse a sender that is not the app page', async () => {
    await expect(newIpc(false).call('mcp:state')).rejects.toThrow('Untrusted IPC sender');
  });
});

describe('the channels of the app updates', () => {
  const temp = tempFolder();

  function updatesIpc() {
    const updater = new FakeUpdater();
    const opened: string[] = [];
    const updates = new AppUpdates({
      updater,
      settings: new SettingsFile(path.join(temp.dir, 'settings.json'), 'updates'),
      version: '1.1.0',
      installable: 'yes',
      clock: () => new Date(2026, 11, 21, 9, 0),
    });
    const channels = updateChannels(updates, (url) => opened.push(url));
    return { updater, opened, ipc: newIpc(true, noBackups(), noDemo(), channels) };
  }

  it('updates:check, setAutomatic, and state reach the app updates', async () => {
    const { updater, ipc } = updatesIpc();

    expect(await ipc.call('updates:check')).toMatchObject({ status: 'checking' });
    updater.finds('1.2.0');
    await ipc.call('updates:setAutomatic', false);

    expect(await ipc.call('updates:state')).toMatchObject({ status: 'downloading', automatic: false });
  });

  it('updates:install installs the ready update, and updates:openReleaseNotes opens its release page', async () => {
    const { updater, opened, ipc } = updatesIpc();
    await ipc.call('updates:check');
    updater.finds('1.2.0');
    updater.downloaded('1.2.0');

    await ipc.call('updates:install');
    await ipc.call('updates:openReleaseNotes');

    expect(updater.installs).toBe(1);
    expect(opened).toEqual(['https://github.com/olena-palii/HomeCapital/releases/tag/v1.2.0']);
  });

  it('rejects the channels of the app updates from an untrusted sender', async () => {
    const { updater } = updatesIpc();
    const ipc = newIpc(false);

    await expect(ipc.call('updates:check')).rejects.toThrow('Untrusted IPC sender');
    expect(updater.checks).toBe(0);
  });
});

describe('the channels of the demo', () => {
  const temp = tempFolder();

  it('demo:state, demo:openOwn, and demo:remove reach the demo database', async () => {
    const switched: string[] = [];
    const demo = new DemoDatabase({
      folder: temp.dir,
      migrationsFolder: path.join(process.cwd(), 'electron/db/migrations'),
      seedDir: path.join(process.cwd(), 'electron/db/seed'),
      settings: new SettingsFile(path.join(temp.dir, 'settings.json'), 'demo'),
      services: () => newServices(),
      today: () => '2026-12-17',
      switchTo: (file) => switched.push(file),
    });
    const ipc = newIpc(true, noBackups(), demoChannels(demo));
    fs.writeFileSync(demo.demoPath, '');

    expect(await ipc.call('demo:state')).toEqual({ open: false, welcome: false });
    await ipc.call('demo:openOwn');
    expect(await ipc.call('demo:remove')).toEqual({ ok: true, data: undefined });

    expect(switched).toEqual([demo.ownPath, demo.ownPath]);
    expect(fs.existsSync(demo.demoPath)).toBe(false);
  });
});
