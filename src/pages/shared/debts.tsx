// Debts as pages show them (user-interface.md 5.24, Debts): a direction, the status of a debt, its progress, and the
// warning of a debt without an opening transaction. Drawn from props alone.

import { TriangleAlert } from 'lucide-react';
import { ProgressBar, StatusBadge, Tooltip } from '../../components/base';
import { formatAmount, formatPercent } from '../../format/formatters';
import { classes } from '../../styles/classes';
import { debtStatusViews, directionViews, NO_OPENING } from './debt-views';
import type { DebtDirection, DebtStatus } from './debt-views';

/** A direction with its icon in its status color, and its name. */
export function DirectionLabel({ direction }: { direction: DebtDirection }) {
  const { icon: Icon, color, label } = directionViews[direction];
  return (
    <span className="inline-flex items-center gap-1.5">
      <Icon className={classes('size-4 shrink-0', color)} strokeWidth={2.25} aria-hidden />
      <span>{label}</span>
    </span>
  );
}

/** The status of a debt as a badge: a dot in a table cell, soft in the details panel. */
export function DebtStatusBadge({ status, variant = 'dot' }: { status: DebtStatus; variant?: 'dot' | 'soft' }) {
  const { kind, icon, label } = debtStatusViews[status];
  return <StatusBadge kind={kind} icon={icon} label={label} variant={variant} />;
}

/** What came back of To repay, as a bar with its percent. */
export function DebtProgress({ progress }: { progress: number }) {
  return <ProgressBar value={progress} label={formatPercent(progress)} aria-label="Progress" />;
}

/**
 * The amount of a debt, with the warning before it when no transaction opened it: the amount is the one typed. The
 * warning takes no height of its own, so the row keeps the height of the amount.
 */
export function DebtAmount({ amount, opened }: { amount: number; opened: boolean }) {
  return (
    <span className="font-numeric">
      {!opened && (
        <Tooltip content={NO_OPENING}>
          <span role="img" aria-label={NO_OPENING} className="mr-1.5 inline-flex h-0 items-center align-middle">
            <TriangleAlert className="size-4 text-warning" aria-hidden />
          </span>
        </Tooltip>
      )}
      {formatAmount(amount)}
    </span>
  );
}
