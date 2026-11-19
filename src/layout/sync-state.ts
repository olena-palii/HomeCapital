import type { SyncStatus } from '@services';

/** The states of the sync indicator, which give its color (user-interface.md 3.2, Sync Indicator). */
export type SyncState = 'missing' | 'outdated' | 'synced';

/**
 * The state the sync indicator shows: the first one in the order of user-interface.md 3.2 that applies.
 * @param status - the sync status of every currency.
 */
export function syncState(status: SyncStatus): SyncState {
  const has = (state: 'missing' | 'outdated') => status.currencies.some((c) => c.status === state);
  if (has('missing')) return 'missing';
  if (has('outdated')) return 'outdated';
  return 'synced';
}
