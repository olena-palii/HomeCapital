import { methods } from '@ipc/contract';
import type { Api } from '@ipc/contract';

type Services = Omit<
  Api,
  | 'onDataChanged'
  | 'onSyncChanged'
  | 'onPriceSyncChanged'
  | 'onPricesChanged'
  | 'onBackupFailed'
  | 'onDemoGenerating'
  | 'platform'
>;

/** Methods a test gives the fake: any subset of any service. */
export type ApiStubs = { [N in keyof Services]?: Partial<Services[N]> };

/** Sends the main-to-renderer events to the listeners the component registered. */
export type FakeApi = {
  emitDataChanged(): void;
  emitSyncChanged(): void;
  emitPriceSyncChanged(): void;
  emitPricesChanged(): void;
  /** Sends the event of a failed scheduled backup with its reason. */
  emitBackupFailed(message: string): void;
  /** Sends the event of the generation of the demo: true when it starts, false when it ends. */
  emitDemoGenerating(generating: boolean): void;
};

/** Listeners of one event; `subscribe` returns the unsubscribe function, as the preload does. */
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

/**
 * Sets `window.api` to a fake for component tests. Every method of the contract exists; a method the test did not
 * stub throws, so an unexpected call to the main process fails the test.
 * @param stubs - the service methods the test expects the component to call.
 * @returns functions that send the main-to-renderer events.
 */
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
  const backupFailed = new Set<(message: string) => void>();
  const demoGenerating = new Set<(generating: boolean) => void>();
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
  };
}
