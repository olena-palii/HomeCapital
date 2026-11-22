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
/** The tooltip while rates are being downloaded. */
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
  // Both last at least 400 ms, so a quick startup answer or a short sync does not flash.
  const checking = useLoadingIndicator(status === undefined, { showAfter: 0 });
  const syncing = useLoadingIndicator(status?.syncing === true, { showAfter: 0 });
  const state = checking || !status ? undefined : syncState(status);
  const line = !state ? checkingLine : syncing ? syncingLine : lines[state];

  const badge = {
    state: state ?? 'checking',
    // Syncing... looks like Checking...: a quiet turning badge, whatever the state underneath.
    syncing: state !== undefined && syncing,
    tooltip: [line, openLine],
    onClick: onOpen,
  } satisfies SyncBadgeProps;

  return (
    <>
      {/* From 720px of header: the invisible badges of every text keep room for the widest, so the dropdowns do not
          move. */}
      <span className="hidden @min-[45rem]:grid">
        {reserved.map((props, i) => (
          <SyncBadge key={i} {...props} className="invisible col-start-1 row-start-1" />
        ))}
        <SyncBadge {...badge} className="col-start-1 row-start-1 justify-self-start" />
      </span>
      {/* Narrower: a circle with the icon; the tooltip still tells the state. */}
      <span className="flex @min-[45rem]:hidden">
        <SyncBadge {...badge} compact />
      </span>
    </>
  );
}
