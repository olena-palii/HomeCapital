import { CircleAlert, CircleCheck, RefreshCw, TriangleAlert } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { StatusBadge } from '../base';
import type { StatusKind, StatusVariant } from '../base';

/** The states a sync badge shows ([user-interface.md 3.2](../../../docs/design/user-interface.md#sync-indicator)). */
export type SyncBadgeState = 'checking' | 'synced' | 'outdated' | 'missing';
export type SyncBadgeVariant = 'pill' | 'dot';

export type SyncBadgeProps = {
  state: SyncBadgeState;
  /** Rates are being downloaded: a turning RefreshCw and "Syncing...", whatever the state. */
  syncing?: boolean;
  /** `pill` (default, header escalating from quiet ghost pill to alert pill) or `dot` inline indicator with short 1-word labels (table cells). */
  variant?: SyncBadgeVariant;
  /** Lines of the tooltip, shown one under another. */
  tooltip?: readonly string[];
  /** Makes the badge a button. */
  onClick?: () => void;
  /** A 28px circle with only the icon, for little room; the text stays its accessible name. */
  compact?: boolean;
  /** Layout only. */
  className?: string;
};

/** The color, header pill variant, icon, and text of each state. */
const views: Record<
  SyncBadgeState,
  { kind: StatusKind; pill: StatusVariant; icon: LucideIcon; label: string; shortLabel: string }
> = {
  checking: { kind: 'neutral', pill: 'ghost', icon: RefreshCw, label: 'Checking...', shortLabel: 'Checking...' },
  synced: { kind: 'success', pill: 'ghost', icon: CircleCheck, label: 'Synced rates', shortLabel: 'Synced' },
  outdated: { kind: 'warning', pill: 'soft', icon: TriangleAlert, label: 'Outdated rates', shortLabel: 'Outdated' },
  missing: { kind: 'error', pill: 'solid', icon: CircleAlert, label: 'Missing rates', shortLabel: 'Missing' },
};

/** A status badge of the sync state of exchange rates: of all currencies in the header, of one on the Currencies page. */
export function SyncBadge({ state, syncing, variant = 'pill', tooltip, onClick, compact, className }: SyncBadgeProps) {
  const { kind, pill, icon, label, shortLabel } = views[state];
  const text = variant === 'dot' ? shortLabel : label;
  const statusVariant: StatusVariant = variant === 'dot' ? 'dot' : syncing ? 'ghost' : pill;
  return (
    <StatusBadge
      kind={syncing ? 'neutral' : kind}
      icon={syncing ? RefreshCw : icon}
      label={syncing ? 'Syncing...' : text}
      variant={statusVariant}
      tooltip={tooltip}
      spinning={syncing || state === 'checking'}
      onClick={onClick}
      compact={compact}
      className={className}
    />
  );
}
