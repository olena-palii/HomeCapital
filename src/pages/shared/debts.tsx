import { TriangleAlert } from 'lucide-react';
import { ProgressBar, StatusBadge, Tooltip } from '../../components/base';
import { formatAmount, formatPercent } from '../../format/formatters';
import { classes } from '../../styles/classes';
import { debtStatusViews, directionViews, NO_OPENING } from './debt-views';
import type { DebtDirection, DebtStatus } from './debt-views';

const TAKES_NO_ROW_HEIGHT = 'h-0';

export function DirectionLabel({ direction }: { direction: DebtDirection }) {
  const { icon: Icon, color, label } = directionViews[direction];
  return (
    <span className="inline-flex items-center gap-1.5">
      <Icon className={classes('size-4 shrink-0', color)} strokeWidth={2.25} aria-hidden />
      <span>{label}</span>
    </span>
  );
}

export function DebtStatusBadge({ status, variant = 'dot' }: { status: DebtStatus; variant?: 'dot' | 'soft' }) {
  const { kind, icon, label } = debtStatusViews[status];
  return <StatusBadge kind={kind} icon={icon} label={label} variant={variant} />;
}

export function DebtProgress({ progress }: { progress: number }) {
  return <ProgressBar value={progress} label={formatPercent(progress)} aria-label="Progress" />;
}

export function DebtAmount({ amount, opened }: { amount: number; opened: boolean }) {
  return (
    <span className="font-numeric">
      {!opened && (
        <Tooltip content={NO_OPENING}>
          <span
            role="img"
            aria-label={NO_OPENING}
            className={classes('mr-1.5 inline-flex items-center align-middle', TAKES_NO_ROW_HEIGHT)}
          >
            <TriangleAlert className="size-4 text-warning" aria-hidden />
          </span>
        </Tooltip>
      )}
      {formatAmount(amount)}
    </span>
  );
}
