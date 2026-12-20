import type { SyncStatus } from '@services';
import { SyncBadge, useLoadingIndicator } from '../components/base';
import { syncState } from './sync-state';
import type { SyncState } from './sync-state';
import type { SyncBadgeProps } from '../components/base';

const lines: Record<SyncState, string> = {
  missing: 'Some amounts cannot be converted.',
  outdated: 'Some rates are not up to date.',
  synced: 'All exchange rates are up to date.',
};

const checkingLine = 'Checking exchange rates...';
const syncingLine = 'Syncing exchange rates...';
const openLine = 'Click to open Currencies for details.';

const reserved: SyncBadgeProps[] = [
  { state: 'checking' },
  { state: 'synced' },
  { state: 'outdated' },
  { state: 'missing' },
  { state: 'synced', syncing: true },
];

export type SyncIndicatorProps = {
  status: SyncStatus | undefined;
  onOpen: () => void;
};

export function SyncIndicator({ status, onOpen }: SyncIndicatorProps) {
  const checking = useLoadingIndicator(status === undefined, { showAfter: 0 });
  const syncing = useLoadingIndicator(status?.syncing === true, { showAfter: 0 });
  const state = checking || !status ? undefined : syncState(status);
  const line = !state ? checkingLine : syncing ? syncingLine : lines[state];

  const badge = {
    state: state ?? 'checking',
    syncing: state !== undefined && syncing,
    tooltip: [line, openLine],
    onClick: onOpen,
  } satisfies SyncBadgeProps;

  return (
    <>
      <span className="hidden @min-[45rem]:grid">
        {reserved.map((props, i) => (
          <SyncBadge key={i} {...props} className="invisible col-start-1 row-start-1" />
        ))}
        <SyncBadge {...badge} className="col-start-1 row-start-1 justify-self-start" />
      </span>
      <span className="flex @min-[45rem]:hidden">
        <SyncBadge {...badge} compact />
      </span>
    </>
  );
}
