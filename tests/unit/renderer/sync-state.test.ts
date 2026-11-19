import { describe, expect, it } from 'vitest';
import type { CurrencySyncStatus, SyncStatus } from '@services';
import { syncState } from '../../../src/layout/sync-state';

/** Sync status of currencies with the given statuses, `syncing` overall when asked. */
const status = (statuses: (CurrencySyncStatus | null)[], syncing = false): SyncStatus => ({
  syncing,
  currencies: statuses.map((s, i) => ({ code: `C${i}`, status: s, syncing: false })),
});

describe('syncState', () => {
  it('takes missing before outdated, else synced, whether or not a sync runs', () => {
    for (const syncing of [false, true]) {
      expect(syncState(status(['outdated', 'missing', 'synced'], syncing))).toBe('missing');
      expect(syncState(status(['synced', 'outdated'], syncing))).toBe('outdated');
      expect(syncState(status(['synced', null], syncing))).toBe('synced');
    }
  });
});
