import { CircleAlert, CircleCheck, RefreshCw, TriangleAlert } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { StatusBadge } from './StatusBadge';
import type { StatusKind, StatusVariant } from './StatusBadge';

export type SyncBadgeState = 'checking' | 'synced' | 'outdated' | 'missing' | 'unverified';
export type SyncBadgeVariant = 'pill' | 'dot';

export type SyncBadgeProps = {
  state: SyncBadgeState;
  syncing?: boolean;
  variant?: SyncBadgeVariant;
  tooltip?: readonly string[];
  onClick?: () => void;
  compact?: boolean;
  className?: string;
};

const views: Record<
  SyncBadgeState,
  { kind: StatusKind; pill: StatusVariant; icon: LucideIcon; label: string; shortLabel: string }
> = {
  checking: { kind: 'neutral', pill: 'ghost', icon: RefreshCw, label: 'Checking...', shortLabel: 'Checking...' },
  synced: { kind: 'success', pill: 'ghost', icon: CircleCheck, label: 'Synced rates', shortLabel: 'Synced' },
  outdated: { kind: 'warning', pill: 'soft', icon: TriangleAlert, label: 'Outdated rates', shortLabel: 'Outdated' },
  missing: { kind: 'error', pill: 'solid', icon: CircleAlert, label: 'Missing rates', shortLabel: 'Missing' },
  unverified: { kind: 'error', pill: 'solid', icon: CircleAlert, label: 'Unverified', shortLabel: 'Unverified' },
};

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
