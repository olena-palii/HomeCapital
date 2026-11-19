import type { SyncStatus } from '@services';
import { useLoadingIndicator } from '../components/base';
import { SyncBadge } from '../components/data/SyncBadge';
import type { SyncBadgeProps } from '../components/data/SyncBadge';
import { syncState } from './sync-state';
import type { SyncState } from './sync-state';

/** The first tooltip line of each state (user-interface.md 3.2, Sync Indicator). */
const lines: Record<SyncState, string> = {
  missing: 'Some amounts cannot be converted.',
  outdated: 'Some rates are not up to date.',
  synced: 'All exchange rates are up to date.',
};

/** The tooltip while the status is not known yet. */
const checkingLine = 'Checking exchange rates...';
/** The tooltip while a sync runs; only the color still shows the state. */
const syncingLine = 'Syncing exchange rates...';
/** The last line of every tooltip. */
const openLine = 'Click to open Currencies for details.';

/** Every text the badge can show: the four states, and syncing. */
const reserved: SyncBadgeProps[] = [
  { state: 'checking' },
  { state: 'synced' },
  { state: 'outdated' },
  { state: 'missing' },
  { state: 'synced', syncing: true },
];

export type SyncIndicatorProps = {
  /** Sync status of every currency; `undefined` until it is known. */
  status: SyncStatus | undefined;
  /** Opens Data → Currencies, where the status of each currency is shown. */
  onOpen: () => void;
};

/** The sync indicator of user-interface.md 3.2: the combined sync status of all currencies. */
export function SyncIndicator({ status, onOpen }: SyncIndicatorProps) {
  // Both last at least 400 ms, so a quick answer or a short sync is still seen.
  const checking = useLoadingIndicator(status === undefined, { showAfter: 0 });
  const turning = useLoadingIndicator(status?.syncing === true, { showAfter: 0 });
  const state = checking || !status ? undefined : syncState(status);
  const line = !state ? checkingLine : turning ? syncingLine : lines[state];

  return (
    // The invisible badges of every text keep room for the widest, so the dropdowns do not move.
    <span className="grid">
      {reserved.map((badge, i) => (
        <SyncBadge key={i} {...badge} className="invisible col-start-1 row-start-1" />
      ))}
      <SyncBadge
        state={state ?? 'checking'}
        syncing={state !== undefined && turning}
        tooltip={[line, openLine]}
        onClick={onOpen}
        className="col-start-1 row-start-1 justify-self-start"
      />
    </span>
  );
}
