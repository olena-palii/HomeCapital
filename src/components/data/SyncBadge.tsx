import { CircleAlert, CircleCheckBig, RefreshCw, TriangleAlert } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { StatusBadge } from '../base';
import type { StatusKind } from '../base';

/** The states a sync badge shows ([user-interface.md 3.2](../../../docs/design/user-interface.md#sync-indicator)). */
export type SyncBadgeState = 'checking' | 'synced' | 'outdated' | 'missing';

export type SyncBadgeProps = {
  state: SyncBadgeState;
  /** Rates are being downloaded: a turning RefreshCw and "Syncing...", in the color of the state. */
  syncing?: boolean;
  /** Lines of the tooltip, shown one under another. */
  tooltip?: readonly string[];
  /** Makes the badge a button. */
  onClick?: () => void;
  /** Layout only. */
  className?: string;
};

/** The color, icon, and text of each state. */
const views: Record<SyncBadgeState, { kind: StatusKind; icon: LucideIcon; label: string }> = {
  checking: { kind: 'neutral', icon: RefreshCw, label: 'Checking...' },
  synced: { kind: 'success', icon: CircleCheckBig, label: 'Synced rates' },
  outdated: { kind: 'warning', icon: TriangleAlert, label: 'Outdated rates' },
  missing: { kind: 'error', icon: CircleAlert, label: 'Missing rates' },
};

/** A status badge of the sync state of exchange rates: of all currencies in the header, of one on the Currencies page. */
export function SyncBadge({ state, syncing, tooltip, onClick, className }: SyncBadgeProps) {
  const { kind, icon, label } = views[state];
  return (
    <StatusBadge
      kind={kind}
      icon={syncing ? RefreshCw : icon}
      label={syncing ? 'Syncing...' : label}
      tooltip={tooltip}
      spinning={syncing || state === 'checking'}
      onClick={onClick}
      className={className}
    />
  );
}
