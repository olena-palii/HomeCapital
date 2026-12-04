import { formatCompactAmount, formatPercent, withSymbol } from '../../format/formatters';
import { classes } from '../../styles/classes';
import { formatRunway } from './runway';
import type { RunwayValue } from './runway';

export type RunwayScenarioCardProps = {
  title: string;
  badge?: string;
  badgeTone?: 'success' | 'info' | 'warning';
  monthlySpend: number;
  currencySymbol: string;
  passiveCoveragePercent: number | null;
  covered: boolean;
  withoutPassive: RunwayValue | null;
  withPassive: RunwayValue | null;
};

const BADGE_CLASSES: Record<NonNullable<RunwayScenarioCardProps['badgeTone']>, string> = {
  success: 'border-success-border bg-success-soft text-success-text',
  info: 'border-info-border bg-info-soft text-info-text',
  warning: 'border-warning-light/60 bg-warning-soft text-warning-text',
};

/** Card displaying one capital runway spending scenario without and with net passive income. */
export function RunwayScenarioCard({
  title,
  badge,
  badgeTone = 'info',
  monthlySpend,
  currencySymbol,
  passiveCoveragePercent,
  covered,
  withoutPassive,
  withPassive,
}: RunwayScenarioCardProps) {
  return (
    <div className="flex flex-col gap-3 rounded-lg border border-border bg-surface-muted p-4">
      <div className="flex items-center justify-between gap-2 whitespace-nowrap">
        <span className="font-body font-semibold text-heading">{title}</span>
        {badge && (
          <span
            className={classes(
              'font-caption shrink-0 rounded-full border px-2 py-0.5 font-medium',
              BADGE_CLASSES[badgeTone],
            )}
          >
            {badge}
          </span>
        )}
      </div>
      <div className="font-caption whitespace-nowrap text-text-muted tabular-nums">
        Spend:{' '}
        <span className="font-medium text-heading">
          {withSymbol(formatCompactAmount(monthlySpend), currencySymbol)} / mo
        </span>
        {passiveCoveragePercent !== null && (
          <>
            {' '}
            · Passive covers <span className="font-medium text-success">{formatPercent(passiveCoveragePercent)}</span>
          </>
        )}
      </div>
      <div className="grid grid-cols-2 gap-2.5 border-t border-border pt-2.5">
        <div className="flex flex-col gap-0.5 rounded-md border border-border bg-surface px-2.5 py-2 whitespace-nowrap">
          <span className="font-caption text-text-muted">Without passive</span>
          <span className="font-body font-semibold text-heading tabular-nums">{formatRunway(withoutPassive)}</span>
        </div>
        <div className="flex flex-col gap-0.5 rounded-md border border-border bg-surface px-2.5 py-2 whitespace-nowrap">
          <span className="font-caption text-text-muted">With net passive</span>
          <span className="font-body font-semibold text-heading tabular-nums">
            {formatRunway(withPassive, covered)}
          </span>
        </div>
      </div>
    </div>
  );
}
