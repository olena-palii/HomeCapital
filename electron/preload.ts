import { contextBridge, ipcRenderer } from 'electron';
import {
  BACKUP_FAILED,
  DATA_CHANGED,
  DEMO_GENERATING,
  PRICE_SYNC_CHANGED,
  PRICES_CHANGED,
  SYNC_CHANGED,
  methods,
} from '@ipc/contract';
import type { Api } from '@ipc/contract';

// Imports only `@ipc/contract`: the rest of `@ipc` is main-process code.

/** One function per method in `methods`, invoking the channel `service:method`. */
const invokers = Object.fromEntries(
  Object.entries(methods).map(([name, names]) => [
    name,
    Object.fromEntries(
      names.map((method: string) => [method, (...args: unknown[]) => ipcRenderer.invoke(`${name}:${method}`, ...args)]),
    ),
  ]),
) as Omit<
  Api,
  | 'onDataChanged'
  | 'onSyncChanged'
  | 'onPriceSyncChanged'
  | 'onPricesChanged'
  | 'onBackupFailed'
  | 'onDemoGenerating'
  | 'platform'
>;

/**
 * Subscribes `cb` to a main-to-renderer event. `cb` gets no arguments, so the IPC event never reaches the page.
 * @param channel - event channel.
 * @param cb - called on every event.
 * @returns unsubscribe.
 */
function subscribe(channel: string, cb: () => void): () => void {
  const listener = () => cb();
  ipcRenderer.on(channel, listener);
  return () => ipcRenderer.off(channel, listener);
}

/**
 * Subscribes `cb` to the event of a failed scheduled backup. `cb` gets its reason only, never the IPC event.
 * @param cb - called with the reason of each failure.
 * @returns unsubscribe.
 */
function subscribeBackupFailed(cb: (message: string) => void): () => void {
  const listener = (_event: unknown, message: unknown) => cb(String(message));
  ipcRenderer.on(BACKUP_FAILED, listener);
  return () => ipcRenderer.off(BACKUP_FAILED, listener);
}

/**
 * Subscribes `cb` to the event of the generation of the demo. `cb` gets whether it is generating, never the IPC event.
 * @param cb - called when the generation starts and ends.
 * @returns unsubscribe.
 */
function subscribeDemoGenerating(cb: (generating: boolean) => void): () => void {
  const listener = (_event: unknown, generating: unknown) => cb(generating === true);
  ipcRenderer.on(DEMO_GENERATING, listener);
  return () => ipcRenderer.off(DEMO_GENERATING, listener);
}

const api: Api = {
  ...invokers,
  onDataChanged: (cb) => subscribe(DATA_CHANGED, cb),
  onSyncChanged: (cb) => subscribe(SYNC_CHANGED, cb),
  onPriceSyncChanged: (cb) => subscribe(PRICE_SYNC_CHANGED, cb),
  onPricesChanged: (cb) => subscribe(PRICES_CHANGED, cb),
  onBackupFailed: subscribeBackupFailed,
  onDemoGenerating: subscribeDemoGenerating,
  platform: process.platform,
};

contextBridge.exposeInMainWorld('api', api);
