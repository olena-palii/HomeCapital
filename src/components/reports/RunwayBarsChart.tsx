import { formatCompactAmount, withSymbol } from '../../format/formatters';
import { chartSeriesColors } from '../../styles/chart-colors';
import { formatRunway } from './runway';
import type { RunwayValue } from './runway';

export type RunwayBarScenario = {
  key: string;
  title: string;
  monthlySpend: number;
  covered: boolean;
  withoutPassive: RunwayValue | null;
  withPassive: RunwayValue | null;
};

export type RunwayBarsChartProps = {
  scenarios: RunwayBarScenario[];
  currencySymbol: string;
};

/** Horizontal two-part bars comparing runway scenarios on a shared axis of months. */
export function RunwayBarsChart({ scenarios, currencySymbol }: RunwayBarsChartProps) {
  const maxMonths = Math.max(
    1,
    ...scenarios.map((s) => {
      const base = s.withoutPassive?.total_months ?? 0;
      const withP = s.covered ? base * 1.35 : (s.withPassive?.total_months ?? base);
      return Math.max(base, withP);
    }),
  );

  return (
    <div className="@container flex flex-col gap-3 rounded-lg border border-border bg-surface p-4">
      <div className="flex flex-col divide-y divide-border">
        {scenarios.map((s) => {
          const baseMonths = s.withoutPassive?.total_months ?? 0;
          const basePct = Math.min(100, (baseMonths / maxMonths) * 100);
          const extraPct = s.covered
            ? Math.max(0, 100 - basePct)
            : s.withPassive !== null
              ? Math.max(0, Math.min(100 - basePct, ((s.withPassive.total_months - baseMonths) / maxMonths) * 100))
              : 0;
          const withoutLabel = formatRunway(s.withoutPassive);
          const withLabel = formatRunway(s.withPassive, s.covered);

          return (
            <div key={s.key} className="flex flex-col gap-1.5 py-2.5 first:pt-0 last:pb-0">
              <div className="flex flex-col gap-0.5 @min-[34rem]:flex-row @min-[34rem]:items-center @min-[34rem]:justify-between @min-[34rem]:gap-2">
                <span className="inline-flex items-baseline gap-2 whitespace-nowrap">
                  <span className="font-body font-semibold text-heading">{s.title}</span>
                  <span className="font-caption text-text-muted tabular-nums">
                    ({withSymbol(formatCompactAmount(s.monthlySpend), currencySymbol)}/mo)
                  </span>
                </span>
                <span className="font-caption inline-flex items-center gap-1.5 whitespace-nowrap tabular-nums">
                  <span className="font-semibold text-heading">{withoutLabel}</span>
                  <span className="text-text-muted">→</span>
                  <span className="font-semibold text-success">{withLabel}</span>
                </span>
              </div>
              <div
                className="flex h-3 w-full overflow-hidden rounded-full bg-surface-subtle"
                role="img"
                aria-label={`${s.title}: ${withoutLabel} to ${withLabel}`}
              >
                {basePct > 0 && (
                  <div
                    style={{ width: `${basePct}%`, backgroundColor: chartSeriesColors.runway }}
                    className="h-full shrink-0"
                  />
                )}
                {extraPct > 0 && (
                  <div
                    style={{ width: `${extraPct}%`, backgroundColor: chartSeriesColors.runwayPassive }}
                    className="h-full shrink-0"
                  />
                )}
              </div>
            </div>
          );
        })}
      </div>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 pt-1 font-caption text-text-muted">
        <span className="inline-flex items-center gap-1.5">
          <span className="inline-block size-2.5 rounded-xs" style={{ backgroundColor: chartSeriesColors.runway }} />
          Without passive income
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span
            className="inline-block size-2.5 rounded-xs"
            style={{ backgroundColor: chartSeriesColors.runwayPassive }}
          />
          Extra from passive income
        </span>
      </div>
    </div>
  );
}
