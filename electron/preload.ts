import { contextBridge, ipcRenderer } from 'electron';
import {
  BACKUP_FAILED,
  BANK_SYNC_CHANGED,
  DATA_CHANGED,
  DEMO_GENERATING,
  PRICE_SYNC_CHANGED,
  PRICES_CHANGED,
  SYNC_CHANGED,
  UPDATE_CHANGED,
  methods,
} from '@ipc/contract';
import type { Api, UpdateState } from '@ipc/contract';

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
  | 'onUpdateChanged'
  | 'onBankSyncChanged'
  | 'platform'
>;

type Unsubscribe = () => void;
function subscribeWithoutIpcEvent(channel: string, cb: () => void): Unsubscribe {
  const listener = () => cb();
  ipcRenderer.on(channel, listener);
  return () => ipcRenderer.off(channel, listener);
}

function subscribeBackupFailed(cb: (message: string) => void): Unsubscribe {
  const listener = (_event: unknown, message: unknown) => cb(String(message));
  ipcRenderer.on(BACKUP_FAILED, listener);
  return () => ipcRenderer.off(BACKUP_FAILED, listener);
}

function subscribeDemoGenerating(cb: (generating: boolean) => void): Unsubscribe {
  const listener = (_event: unknown, generating: unknown) => cb(generating === true);
  ipcRenderer.on(DEMO_GENERATING, listener);
  return () => ipcRenderer.off(DEMO_GENERATING, listener);
}

function subscribeUpdateChanged(cb: (state: UpdateState) => void): Unsubscribe {
  const listener = (_event: unknown, state: UpdateState) => cb(state);
  ipcRenderer.on(UPDATE_CHANGED, listener);
  return () => ipcRenderer.off(UPDATE_CHANGED, listener);
}

const api: Api = {
  ...invokers,
  onDataChanged: (cb) => subscribeWithoutIpcEvent(DATA_CHANGED, cb),
  onSyncChanged: (cb) => subscribeWithoutIpcEvent(SYNC_CHANGED, cb),
  onPriceSyncChanged: (cb) => subscribeWithoutIpcEvent(PRICE_SYNC_CHANGED, cb),
  onPricesChanged: (cb) => subscribeWithoutIpcEvent(PRICES_CHANGED, cb),
  onBackupFailed: subscribeBackupFailed,
  onDemoGenerating: subscribeDemoGenerating,
  onUpdateChanged: subscribeUpdateChanged,
  onBankSyncChanged: (cb) => subscribeWithoutIpcEvent(BANK_SYNC_CHANGED, cb),
  platform: process.platform,
};

contextBridge.exposeInMainWorld('api', api);
