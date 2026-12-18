import type { IpcMainInvokeEvent } from 'electron';
import { createServices } from '@services';
import type { Services } from '@services';
import { memoryDb } from '@db';
import type { DrizzleDB } from '@db';
import os from 'node:os';
import path from 'node:path';
import { registerHandlers } from '@ipc/handlers';
import type { BackupChannels, DemoChannels } from '@ipc';
import { BackupSchedule, backupChannels, backupFolder } from '../../../electron/backup-schedule';
import { SettingsFile } from '../../../electron/settings-file';
import { FakeRatesClient, NOW } from '../rates/helpers';

type Handler = (event: IpcMainInvokeEvent, ...args: unknown[]) => unknown;

/** Sender event; the test's `isTrusted` decides whether it is trusted. */
export const EVENT = {} as IpcMainInvokeEvent;

export type Ipc = {
  services: Services;
  /** Closes the database, so every service call throws. */
  closeDb(): void;
  /** Registered channels, in registration order. */
  channels: string[];
  /** Calls a channel as the renderer would; rejects for an unknown channel. */
  call(channel: string, ...args: unknown[]): Promise<unknown>;
};

/**
 * Every service on one in-memory DB, with today at `NOW` and no rates online.
 * @param db - the DB the services use.
 */
export function newServices(db: DrizzleDB = memoryDb()): Services {
  return createServices(db, new FakeRatesClient(() => undefined), () => NOW);
}

/**
 * The channels of a schedule that is off, for tests that do not call them: its settings file is never written, and
 * no backup or folder dialog is ever made.
 */
export function noBackups(): BackupChannels {
  const schedule = new BackupSchedule({
    settings: new SettingsFile(path.join(os.tmpdir(), 'gc-no-backups', 'settings.json'), 'backups'),
    create: () => {
      throw new Error('No backups in this test');
    },
    version: '0.0.0',
    now: () => new Date(),
    files: backupFolder,
  });
  return backupChannels(schedule, () => Promise.resolve(null));
}

/** The channels of a demo that is closed, for tests that do not call them. */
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

/**
 * Handlers registered on a fake `ipcMain.handle`, over services on an in-memory DB.
 * @param trusted - whether every sender is trusted.
 * @param backups - the channels of the scheduled backups.
 * @param demo - the channels of the demo.
 */
export function newIpc(trusted = true, backups = noBackups(), demo = noDemo()): Ipc {
  const db = memoryDb();
  const services = newServices(db);
  const handlers = new Map<string, Handler>();
  registerHandlers(
    (channel, fn) => handlers.set(channel, fn),
    services,
    () => trusted,
    backups,
    demo,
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
