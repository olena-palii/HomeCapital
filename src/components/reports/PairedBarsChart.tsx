import { useState } from 'react';
import { formatAmount, formatCompactAmount, formatPercent, withSymbol } from '../../format/formatters';
import { chartSeriesColors } from '../../styles/chart-colors';
import { classes } from '../../styles/classes';
import { ChartTooltip } from './ChartTooltip';
import type { ChartTooltipRow } from './ChartTooltip';
import { ColorDot } from './ColorDot';

export type PairedBarGroup = {
  key: string;
  label: string;
  color?: string | null;
  valueA: number;
  valueB: number;
  diff: number;
  percent: number | null;
  /** Which direction of change is favorable for this group, when it differs from that of the chart. */
  favorable?: 'up' | 'down';
};

export type PairedBarsChartProps = {
  yearA: number;
  yearB: number;
  groups: PairedBarGroup[];
  currencySymbol: string;
  /** Which direction of change is favorable: `'up'` (default) or `'down'`, as for expenses. */
  favorable?: 'up' | 'down';
};

function formatSignedAmount(diff: number, currencySymbol: string, compact = false): string {
  const isZero = Math.abs(diff) < 0.005;
  const formatted = compact ? formatCompactAmount(Math.abs(diff)) : formatAmount(Math.abs(diff));
  const amountText = withSymbol(formatted, currencySymbol);
  return isZero ? amountText : `${diff > 0 ? '+' : '-'}${amountText}`;
}

function formatSignedPercent(percent: number): string {
  if (Math.abs(percent) < 0.05) return formatPercent(0);
  return `${percent > 0 ? '+' : '-'}${formatPercent(Math.abs(percent))}`;
}

function formatDiffTooltip(diff: number, percent: number | null, currencySymbol: string): string {
  const signedAmount = formatSignedAmount(diff, currencySymbol);
  if (percent === null) return signedAmount;
  return `${signedAmount} (${formatSignedPercent(percent)})`;
}

function diffToneClass(diff: number, favorable: 'up' | 'down'): string {
  if (Math.abs(diff) < 0.005) return 'text-text-secondary';
  const good = favorable === 'up' ? diff > 0 : diff < 0;
  return good ? 'text-success' : 'text-danger';
}

/** The color of a mark whose group has none: that of the Other part of the charts. */
const neutralColor = chartSeriesColors.other;
/** The least length of an arrow, from the center of the dot to the tip, and the length of its head, in pixels. */
const minArrow = 24;
const headLength = 10;

/** The year B end of an arrow keeps its place; the dot of year A stands at least `minArrow` before it. */
function arrowLength(distance: number): string {
  return `max(${distance}%, ${minArrow}px)`;
}

/**
 * A row per group on one scale, from the least value or zero to the greatest value or zero, with a zero line when the
 * scale crosses zero: a hollow dot at the value of Year A and an arrow from it to the value
 * of Year B, in the color of the group, with the value of Year B at the tip and the difference on the right in the
 * color of its direction. Equal values draw the dot alone.
 */
export function PairedBarsChart({
  yearA,
  yearB,
  groups,
  currencySymbol,
  favorable: chartFavorable = 'up',
}: PairedBarsChartProps) {
  const [hoveredKey, setHoveredKey] = useState<string | null>(null);
  const values = groups.flatMap((g) => [g.valueA, g.valueB]);
  const low = Math.min(0, ...values);
  const high = Math.max(0, ...values);
  const span = high - low || 1;
  const placeOf = (value: number) => ((value - low) / span) * 100;
  const zero = placeOf(0);
  const crossesZero = low < 0 && high > 0;

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 font-caption text-text-muted">
        <span className="inline-flex items-center gap-1.5">
          <span className="size-2.5 shrink-0 rounded-full border-2 border-text-muted bg-surface" aria-hidden />
          <span>{yearA}</span>
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="inline-flex shrink-0 items-center" aria-hidden>
            <span className="h-0.5 w-3 bg-text-muted" />
            <span className="border-y-4 border-l-[7px] border-y-transparent border-l-text-muted" />
          </span>
          <span>{yearB}</span>
        </span>
      </div>

      <div className="flex flex-col gap-4">
        {groups.map((group, index) => {
          const favorable = group.favorable ?? chartFavorable;
          const tone = diffToneClass(group.diff, favorable);
          const color = group.color ?? neutralColor;
          const placeA = placeOf(group.valueA);
          const placeB = placeOf(group.valueB);
          const direction = Math.abs(group.valueB - group.valueA) < 0.005 ? 'none' : placeB > placeA ? 'up' : 'down';
          const length = arrowLength(Math.abs(placeB - placeA));
          const dotAt =
            direction === 'none'
              ? `${placeA}%`
              : direction === 'up'
                ? `calc(${placeB}% - ${length})`
                : `calc(${placeB}% + ${length})`;
          const valueB = withSymbol(formatCompactAmount(group.valueB), currencySymbol);
          const tooltipRows: ChartTooltipRow[] = [
            { color, label: String(yearA), value: withSymbol(formatAmount(group.valueA), currencySymbol) },
            { color, label: String(yearB), value: withSymbol(formatAmount(group.valueB), currencySymbol) },
            { label: 'Difference', value: formatDiffTooltip(group.diff, group.percent, currencySymbol) },
          ];

          return (
            <div
              key={group.key}
              data-group={group.key}
              className="relative grid grid-cols-[6.5rem_minmax(0,1fr)_4.5rem] items-center gap-2 rounded-md p-1.5 transition-colors hover:bg-surface-muted md:grid-cols-[10rem_minmax(0,1fr)_8.5rem] md:gap-4"
              onMouseEnter={() => setHoveredKey(group.key)}
              onMouseLeave={() => setHoveredKey((current) => (current === group.key ? null : current))}
            >
              <div className="flex min-w-0 items-center gap-2 font-body font-medium text-heading">
                {group.color && <ColorDot color={group.color} />}
                <span className="truncate">{group.label}</span>
              </div>

              {/* The margins hold the dot of a short arrow at an end of the scale and the value of Year B. */}
              <div className="px-14 md:px-16">
                <div data-part="plot" className="relative h-6">
                  {crossesZero && (
                    <span
                      data-part="zero"
                      aria-hidden
                      className="absolute inset-y-0 w-px -translate-x-1/2 bg-border-strong"
                      style={{ left: `${zero}%` }}
                    />
                  )}
                  <div data-part="mark" data-direction={direction} aria-hidden>
                    {direction !== 'none' && (
                      <span
                        data-part="shaft"
                        className="absolute top-1/2 h-0.5 -translate-y-1/2"
                        style={{
                          backgroundColor: color,
                          left: direction === 'up' ? dotAt : `calc(${placeB}% + ${headLength - 2}px)`,
                          width: `calc(${length} - ${headLength - 2}px)`,
                        }}
                      />
                    )}
                    {direction === 'up' && (
                      <span
                        data-part="head"
                        className="absolute top-1/2 size-0 -translate-y-1/2 border-y-[5px] border-y-transparent"
                        style={{
                          left: `calc(${placeB}% - ${headLength}px)`,
                          borderLeft: `${headLength}px solid ${color}`,
                        }}
                      />
                    )}
                    {direction === 'down' && (
                      <span
                        data-part="head"
                        className="absolute top-1/2 size-0 -translate-y-1/2 border-y-[5px] border-y-transparent"
                        style={{ left: `${placeB}%`, borderRight: `${headLength}px solid ${color}` }}
                      />
                    )}
                    <span
                      data-part="dot"
                      className="absolute top-1/2 size-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 bg-surface"
                      style={{ left: dotAt, borderColor: color }}
                    />
                  </div>
                  <span
                    className="font-numeric absolute top-1/2 -translate-y-1/2 text-xs whitespace-nowrap text-text-secondary tabular-nums"
                    style={
                      direction === 'down'
                        ? { right: `calc(${100 - placeB}% + 6px)` }
                        : { left: `calc(${placeB}% + ${direction === 'none' ? 10 : 6}px)` }
                    }
                  >
                    {valueB}
                  </span>
                </div>
              </div>

              <div className={classes('font-numeric flex flex-col items-end text-xs leading-snug tabular-nums', tone)}>
                <span className="font-semibold">{formatSignedAmount(group.diff, currencySymbol, true)}</span>
                {group.percent !== null && <span>{formatSignedPercent(group.percent)}</span>}
              </div>

              {hoveredKey === group.key && (
                <div
                  className={classes(
                    'pointer-events-none absolute left-1/2 z-50 -translate-x-1/2',
                    index === 0 ? 'top-full mt-2' : 'bottom-full mb-2',
                  )}
                >
                  <ChartTooltip title={group.label} rows={tooltipRows} />
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
