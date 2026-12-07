import { CircleCheck, Clock, EyeOff } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { StatusBadge } from '../base';
import type { StatusKind } from '../base';

/** Reconciliation status of a statement transaction. */
export type TransactionStatus = 'pending' | 'approved' | 'ignored';

export type TransactionStatusBadgeProps = {
  status: TransactionStatus;
  /** `soft` (default, for details panel) or `dot` (for table cells). */
  variant?: 'soft' | 'dot';
  tooltip?: readonly string[];
  /** Layout only. */
  className?: string;
};

const views: Record<TransactionStatus, { kind: StatusKind; icon: LucideIcon; label: string }> = {
  pending: { kind: 'warning', icon: Clock, label: 'Pending' },
  approved: { kind: 'success', icon: CircleCheck, label: 'Approved' },
  ignored: { kind: 'neutral', icon: EyeOff, label: 'Ignored' },
};

/** Status badge of a statement transaction: Pending, Approved, or Ignored. */
export function TransactionStatusBadge({ status, variant = 'soft', tooltip, className }: TransactionStatusBadgeProps) {
  const { kind, icon, label } = views[status];
  return (
    <StatusBadge kind={kind} icon={icon} label={label} variant={variant} tooltip={tooltip} className={className} />
  );
}
