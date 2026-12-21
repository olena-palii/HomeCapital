import { methods } from '@ipc/contract';
import type { Api, UpdateState } from '@ipc/contract';

type Services = Omit<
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

export type ApiStubs = { [N in keyof Services]?: Partial<Services[N]> };

export type FakeApi = {
  emitDataChanged(): void;
  emitSyncChanged(): void;
  emitPriceSyncChanged(): void;
  emitPricesChanged(): void;
  emitBackupFailed(message: string): void;
  emitDemoGenerating(generating: boolean): void;
  emitUpdateChanged(state: UpdateState): void;
  emitBankSyncChanged(): void;
};

function eventChannel() {
  const listeners = new Set<() => void>();
  return {
    subscribe: (cb: () => void): (() => void) => {
      const listener = () => cb();
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    emit: (): void => {
      for (const listener of [...listeners]) listener();
    },
  };
}

export function installFakeApi(stubs: ApiStubs): FakeApi {
  const services = Object.fromEntries(
    Object.entries(methods).map(([service, names]) => {
      const given: Record<string, unknown> = stubs[service as keyof Services] ?? {};
      return [
        service,
        Object.fromEntries(
          names.map((method: string) => [
            method,
            given[method] ??
              (() => {
                throw new Error(`window.api.${service}.${method} is not stubbed`);
              }),
          ]),
        ),
      ];
    }),
  ) as Services;

  const dataChanged = eventChannel();
  const syncChanged = eventChannel();
  const priceSyncChanged = eventChannel();
  const pricesChanged = eventChannel();
  const bankSyncChanged = eventChannel();
  const backupFailed = new Set<(message: string) => void>();
  const demoGenerating = new Set<(generating: boolean) => void>();
  const updateChanged = new Set<(state: UpdateState) => void>();
  window.api = {
    ...services,
    onDataChanged: dataChanged.subscribe,
    onSyncChanged: syncChanged.subscribe,
    onPriceSyncChanged: priceSyncChanged.subscribe,
    onPricesChanged: pricesChanged.subscribe,
    onBackupFailed: (cb) => {
      const listener = (message: string) => cb(message);
      backupFailed.add(listener);
      return () => backupFailed.delete(listener);
    },
    onDemoGenerating: (cb) => {
      const listener = (generating: boolean) => cb(generating);
      demoGenerating.add(listener);
      return () => demoGenerating.delete(listener);
    },
    onUpdateChanged: (cb) => {
      const listener = (state: UpdateState) => cb(state);
      updateChanged.add(listener);
      return () => updateChanged.delete(listener);
    },
    onBankSyncChanged: bankSyncChanged.subscribe,
    platform: 'test',
  };

  return {
    emitDataChanged: dataChanged.emit,
    emitSyncChanged: syncChanged.emit,
    emitPriceSyncChanged: priceSyncChanged.emit,
    emitPricesChanged: pricesChanged.emit,
    emitBackupFailed: (message) => {
      for (const listener of [...backupFailed]) listener(message);
    },
    emitDemoGenerating: (generating) => {
      for (const listener of [...demoGenerating]) listener(generating);
    },
    emitUpdateChanged: (state) => {
      for (const listener of [...updateChanged]) listener(state);
    },
    emitBankSyncChanged: bankSyncChanged.emit,
  };
}
