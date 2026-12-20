import type { SyncStatus } from '@services';

export type SyncState = 'missing' | 'outdated' | 'synced';

export function syncState(status: SyncStatus): SyncState {
  const has = (state: 'missing' | 'outdated') => status.currencies.some((c) => c.status === state);
  if (has('missing')) return 'missing';
  if (has('outdated')) return 'outdated';
  return 'synced';
}
