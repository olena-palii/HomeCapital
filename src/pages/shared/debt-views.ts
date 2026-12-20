import { ArrowDownLeft, ArrowUpRight, CircleAlert, CircleCheck, Clock } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import type { DebtRow } from '@services';
import type { SelectOption, StatusKind } from '../../components/base';

export type DebtDirection = DebtRow['direction'];
export type DebtStatus = DebtRow['status'];

export const directionViews: Record<DebtDirection, { icon: LucideIcon; color: string; label: string }> = {
  lent: { icon: ArrowUpRight, color: 'text-success', label: 'Lent' },
  borrowed: { icon: ArrowDownLeft, color: 'text-warning', label: 'Borrowed' },
};

export const directionOptions: SelectOption<DebtDirection>[] = (['lent', 'borrowed'] as const).map((value) => ({
  value,
  label: directionViews[value].label,
}));

export const debtStatusViews: Record<DebtStatus, { kind: StatusKind; icon: LucideIcon; label: string }> = {
  open: { kind: 'neutral', icon: Clock, label: 'Open' },
  overdue: { kind: 'error', icon: CircleAlert, label: 'Overdue' },
  closed: { kind: 'success', icon: CircleCheck, label: 'Closed' },
};

export const debtStatusOptions: SelectOption<DebtStatus>[] = (['open', 'overdue', 'closed'] as const).map((value) => ({
  value,
  label: debtStatusViews[value].label,
}));

export const NO_OPENING = 'No opening transaction';

export function differenceName(debt: Pick<DebtRow, 'direction' | 'difference'>): string {
  const difference = debt.difference ?? 0;
  if (debt.direction === 'borrowed' && difference > 0) return 'Cost';
  if (debt.direction === 'lent' && difference > 0) return 'Earned';
  if (difference < 0) return 'Forgiven';
  return 'Difference';
}
