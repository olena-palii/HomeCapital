import { contextBridge, ipcRenderer } from 'electron';
import {
  DATA_CHANGED,
  PRICE_SYNC_CHANGED,
  PRICES_CHANGED,
  SET_THEME_SOURCE,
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
  'onDataChanged' | 'onSyncChanged' | 'onPriceSyncChanged' | 'onPricesChanged' | 'setThemeSource' | 'platform'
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

const api: Api = {
  ...invokers,
  onDataChanged: (cb) => subscribe(DATA_CHANGED, cb),
  onSyncChanged: (cb) => subscribe(SYNC_CHANGED, cb),
  onPriceSyncChanged: (cb) => subscribe(PRICE_SYNC_CHANGED, cb),
  onPricesChanged: (cb) => subscribe(PRICES_CHANGED, cb),
  setThemeSource: (source) => ipcRenderer.send(SET_THEME_SOURCE, source),
  platform: process.platform,
};

contextBridge.exposeInMainWorld('api', api);
