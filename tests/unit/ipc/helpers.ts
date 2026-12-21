import type { IpcMainInvokeEvent } from 'electron';
import { createServices } from '@services';
import type { Services } from '@services';
import { memoryDb } from '@db';
import type { DrizzleDB } from '@db';
import os from 'node:os';
import path from 'node:path';
import { registerHandlers } from '@ipc/handlers';
import type { BackupChannels, DemoChannels, McpChannels, UpdateChannels } from '@ipc';
import { AppUpdates, updateChannels } from '../../../electron/app-updates';
import { FakeUpdater } from '../app-updates/fake-updater';
import { BackupSchedule, backupChannels, backupFolder } from '../../../electron/backup-schedule';
import { SettingsFile } from '../../../electron/settings-file';
import { mcpChannels } from '../../../electron/mcp/channels';
import { McpSettings } from '../../../electron/mcp/settings';
import { FakeRatesClient, NOW } from '../rates/helpers';

type Handler = (event: IpcMainInvokeEvent, ...args: unknown[]) => unknown;

export const EVENT = {} as IpcMainInvokeEvent;

export type Ipc = {
  services: Services;
  closeDb(): void;
  channels: string[];
  call(channel: string, ...args: unknown[]): Promise<unknown>;
};

export function newServices(db: DrizzleDB = memoryDb()): Services {
  return createServices(db, new FakeRatesClient(() => undefined), () => NOW);
}

const SETTINGS_NEVER_WRITTEN = path.join(os.tmpdir(), 'gc-no-backups', 'settings.json');

export function noBackups(): BackupChannels {
  const schedule = new BackupSchedule({
    settings: new SettingsFile(SETTINGS_NEVER_WRITTEN, 'backups'),
    create: () => {
      throw new Error('No backups in this test');
    },
    version: '0.0.0',
    now: () => new Date(),
    files: backupFolder,
  });
  return backupChannels(schedule, () => Promise.resolve(null));
}

export function noDemo(): DemoChannels {
  return {
    state: () => ({ open: false, welcome: false }),
    open: () => {
      throw new Error('No demo in this test');
    },
    openOwn: () => {
      throw new Error('No demo in this test');
    },
    remove: () => {
      throw new Error('No demo in this test');
    },
    dismissWelcome: () => {
      throw new Error('No demo in this test');
    },
  };
}

export function defaultMcp(settingsPath = SETTINGS_NEVER_WRITTEN): McpChannels {
  return mcpChannels(
    new McpSettings(new SettingsFile(settingsPath, 'mcp')),
    { command: '/Applications/Home Capital.app/Contents/MacOS/Home Capital', proxy: '/proxy.js', socket: '/mcp.sock' },
    '/claude_desktop_config.json',
  );
}

export function noUpdates(): UpdateChannels {
  const updates = new AppUpdates({
    updater: new FakeUpdater(),
    settings: new SettingsFile(SETTINGS_NEVER_WRITTEN, 'updates'),
    version: '0.0.0',
    installable: 'not-packaged',
    clock: () => new Date(),
  });
  return updateChannels(updates, () => {
    throw new Error('No release notes in this test');
  });
}

export function newIpc(
  everySenderTrusted = true,
  backups = noBackups(),
  demo = noDemo(),
  updates = noUpdates(),
  mcp = defaultMcp(),
): Ipc {
  const db = memoryDb();
  const services = newServices(db);
  const handlers = new Map<string, Handler>();
  registerHandlers(
    (channel, fn) => handlers.set(channel, fn),
    services,
    () => everySenderTrusted,
    backups,
    demo,
    updates,
    mcp,
  );
  return {
    services,
    closeDb: () => db.close(),
    channels: [...handlers.keys()],
    call(channel, ...args) {
      const handler = handlers.get(channel);
      if (!handler) return Promise.reject(new Error(`No handler for ${channel}`));
      return Promise.resolve(handler(EVENT, ...args));
    },
  };
}
