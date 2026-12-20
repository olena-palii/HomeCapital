import { describe, it, expect } from 'vitest';
import { SyncTracker } from '@services/core/sync-tracker';

describe('SyncTracker reasons', () => {
  it('runAfter runs its work once the work in progress has ended, so it sees what changed meanwhile', async () => {
    const tracker = new SyncTracker<string>();
    let finish!: () => void;
    const events: string[] = [];
    const first = tracker.run(
      () =>
        new Promise<void>((resolve) => {
          finish = () => {
            events.push('first ended');
            resolve();
          };
        }),
    );
    const after = tracker.runAfter(() => {
      events.push('after ran');
      return Promise.resolve('after');
    });
    finish();
    await first;
    expect(await after).toBe('after');
    expect(events).toEqual(['first ended', 'after ran']);
  });

  it('runAfter still runs its work when the work in progress fails', async () => {
    const tracker = new SyncTracker<string>();
    const first = tracker.run(() => Promise.reject(new Error('down')));
    const after = tracker.runAfter(() => Promise.resolve('after'));
    await expect(first).rejects.toThrow('down');
    expect(await after).toBe('after');
  });
});
