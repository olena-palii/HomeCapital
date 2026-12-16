// Debts as pages name them (user-interface.md 5.24, Debts): the icon, color, and name of a direction, the status of a
// debt, and the name of the difference of a closed one.

import { ArrowDownLeft, ArrowUpRight, CircleAlert, CircleCheck, Clock } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import type { DebtRow } from '@services';
import type { SelectOption, StatusKind } from '../../components/base';

export type DebtDirection = DebtRow['direction'];
export type DebtStatus = DebtRow['status'];

/** How each direction is told: Lent is owed to the user, Borrowed the user owes. */
export const directionViews: Record<DebtDirection, { icon: LucideIcon; color: string; label: string }> = {
  lent: { icon: ArrowUpRight, color: 'text-success', label: 'Lent' },
  borrowed: { icon: ArrowDownLeft, color: 'text-warning', label: 'Borrowed' },
};

/** The choices of the Direction filter and field. */
export const directionOptions: SelectOption<DebtDirection>[] = (['lent', 'borrowed'] as const).map((value) => ({
  value,
  label: directionViews[value].label,
}));

/** How each status of a debt is told. */
export const debtStatusViews: Record<DebtStatus, { kind: StatusKind; icon: LucideIcon; label: string }> = {
  open: { kind: 'neutral', icon: Clock, label: 'Open' },
  overdue: { kind: 'error', icon: CircleAlert, label: 'Overdue' },
  closed: { kind: 'success', icon: CircleCheck, label: 'Closed' },
};

/** The choices of the Status filter. */
export const debtStatusOptions: SelectOption<DebtStatus>[] = (['open', 'overdue', 'closed'] as const).map((value) => ({
  value,
  label: debtStatusViews[value].label,
}));

/** The warning of a debt added by hand: nothing tells where its money came from or went. */
export const NO_OPENING = 'No opening transaction';

/**
 * The name of the difference of a closed debt: what a loan cost, what was earned on a lent debt, or what was
 * forgiven of it.
 * @returns `Cost`, `Earned`, `Forgiven`, or `Difference` for any other.
 */
export function differenceName(debt: Pick<DebtRow, 'direction' | 'difference'>): string {
  const difference = debt.difference ?? 0;
  if (debt.direction === 'borrowed' && difference > 0) return 'Cost';
  if (debt.direction === 'lent' && difference > 0) return 'Earned';
  if (debt.direction === 'lent' && difference < 0) return 'Forgiven';
  return 'Difference';
}
