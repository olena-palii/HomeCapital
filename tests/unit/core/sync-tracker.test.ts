import { describe, it, expect } from 'vitest';
import { SyncTracker } from '@services/core/sync-tracker';

/** A piece of work that ends when `finish` is called. */
function pending<R>() {
  let finish!: (value: R) => void;
  const promise = new Promise<R>((resolve) => (finish = resolve));
  return { promise, finish };
}

describe('SyncTracker run', () => {
  it('a call while the work runs gets the result of the running work; a later call runs again', async () => {
    const tracker = new SyncTracker<string>();
    const first = pending<number>();
    let runs = 0;
    const work = () => {
      runs += 1;
      return first.promise;
    };

    const a = tracker.run(work);
    const b = tracker.run(work);
    first.finish(1);

    expect(await Promise.all([a, b])).toEqual([1, 1]);
    expect(runs).toBe(1);

    expect(await tracker.run(() => Promise.resolve(2))).toBe(2);
  });

  it('work that fails does not block the next run', async () => {
    const tracker = new SyncTracker<string>();
    await expect(tracker.run(() => Promise.reject(new Error('down')))).rejects.toThrow('down');
    expect(await tracker.run(() => Promise.resolve('again'))).toBe('again');
  });
});

describe('SyncTracker keys', () => {
  it('a key started twice is syncing until it ended twice', () => {
    const tracker = new SyncTracker<string>();
    expect(tracker.isSyncing()).toBe(false);

    tracker.start(['USD', 'EUR']);
    tracker.start(['USD']);
    tracker.end(['USD', 'EUR']);

    expect([tracker.isSyncing('USD'), tracker.isSyncing('EUR'), tracker.isSyncing()]).toEqual([true, false, true]);

    tracker.end(['USD']);
    expect([tracker.isSyncing('USD'), tracker.isSyncing()]).toEqual([false, false]);
  });

  it('a key repeated in one start counts once', () => {
    const tracker = new SyncTracker<number>();
    tracker.start([1, 1]);
    tracker.end([1]);
    expect(tracker.isSyncing(1)).toBe(false);
  });

  it('tells its listeners only when the set of keys changes', () => {
    const tracker = new SyncTracker<string>();
    let calls = 0;
    tracker.onChanged(() => (calls += 1));

    tracker.start(['USD']);
    tracker.start(['USD']);
    tracker.end(['USD']);
    expect(calls).toBe(1);

    tracker.end(['USD']);
    expect(calls).toBe(2);

    tracker.start([]);
    expect(calls).toBe(2);
  });
});
