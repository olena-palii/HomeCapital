import { useRef, useState } from 'react';
import { Tooltip as TextTooltip, useIsTextCut } from '../base';
import { formatAmount, formatNumber, formatPercent, withSymbol } from '../../format/formatters';
import { classes, focusRing } from '../../styles/classes';
import { ChartTooltip } from './ChartTooltip';
import type { ChartTooltipRow } from './ChartTooltip';
import { ColorDot } from './ColorDot';

export type RankedBarItem = {
  key: string;
  name: string;
  color: string;
  amount: number;
  share: number;
  /** Optional split portion (e.g. mandatory amount) when `showSplit` is true. */
  splitAmount?: number;
  /** Optional transaction count shown in the hover tooltip. */
  count?: number;
  /** Whether clicking this row invokes `onSelect` when `onSelect` is set. Defaults to true. */
  selectable?: boolean;
};

export type RankedBarsChartProps = {
  items: RankedBarItem[];
  currencySymbol: string;
  showSplit?: boolean;
  splitLabels?: [string, string];
  onSelect?: (key: string) => void;
};

/** Horizontal ranked bars with optional split segments, hover tooltip, and click selection. */
export function RankedBarsChart({
  items,
  currencySymbol,
  showSplit = false,
  splitLabels,
  onSelect,
}: RankedBarsChartProps) {
  const [hoveredKey, setHoveredKey] = useState<string | null>(null);

  const maxAmount = Math.max(0, ...items.map((item) => item.amount));
  const primaryLabel = splitLabels?.[0] ?? 'Mandatory';
  const secondaryLabel = splitLabels?.[1] ?? 'Optional';

  return (
    <div className="flex flex-col gap-3">
      <div className="grid grid-cols-[minmax(7rem,11rem)_minmax(0,1fr)_auto] gap-y-1">
        {items.map((item, index) => {
          const totalPct = maxAmount > 0 ? Math.min(100, Math.max(0, (item.amount / maxAmount) * 100)) : 0;
          const hasSplit = showSplit && item.splitAmount !== undefined;
          const clampedSplit = hasSplit ? Math.max(0, Math.min(item.amount, item.splitAmount!)) : 0;
          const remainder = hasSplit ? Math.max(0, item.amount - clampedSplit) : 0;
          const solidPct = maxAmount > 0 ? (clampedSplit / maxAmount) * 100 : 0;
          const fadedPct = maxAmount > 0 ? (remainder / maxAmount) * 100 : 0;

          const tooltipRows: ChartTooltipRow[] = [
            { label: 'Amount', value: withSymbol(formatAmount(item.amount), currencySymbol) },
            { label: 'Share', value: formatPercent(item.share) },
          ];
          if (hasSplit) {
            tooltipRows.push(
              { color: item.color, label: primaryLabel, value: withSymbol(formatAmount(clampedSplit), currencySymbol) },
              { label: secondaryLabel, value: withSymbol(formatAmount(remainder), currencySymbol) },
            );
          }
          if (item.count !== undefined) {
            tooltipRows.push({ label: 'Transactions', value: formatNumber(item.count, 0) });
          }

          const rowContent = (
            <>
              <div className="flex min-w-0 items-center gap-2">
                <ColorDot color={item.color} />
                <BarItemName name={item.name} />
              </div>
              <div className="bg-surface-subtle flex h-3 min-w-0 overflow-hidden rounded">
                {hasSplit ? (
                  <>
                    {solidPct > 0 && (
                      <div
                        data-segment="solid"
                        className="h-full shrink-0"
                        style={{ width: `${solidPct}%`, backgroundColor: item.color }}
                      />
                    )}
                    {fadedPct > 0 && (
                      <div
                        data-segment="faded"
                        className="h-full shrink-0"
                        style={{ width: `${fadedPct}%`, backgroundColor: item.color, opacity: 0.35 }}
                      />
                    )}
                  </>
                ) : (
                  totalPct > 0 && (
                    <div
                      data-segment="solid"
                      className="h-full rounded"
                      style={{ width: `${totalPct}%`, backgroundColor: item.color }}
                    />
                  )
                )}
              </div>
              <div className="flex items-baseline justify-end gap-3 whitespace-nowrap">
                <span className="font-numeric text-text">{withSymbol(formatAmount(item.amount), currencySymbol)}</span>
                <span className="font-numeric w-14 text-right text-text-muted">{formatPercent(item.share)}</span>
              </div>
              {hoveredKey === item.key && (
                <div
                  className={classes(
                    'pointer-events-none absolute left-1/2 z-50 -translate-x-1/2',
                    index === 0 ? 'top-full mt-2' : 'bottom-full mb-2',
                  )}
                >
                  <ChartTooltip title={item.name} titleColor={item.color} rows={tooltipRows} />
                </div>
              )}
            </>
          );

          const canSelect = Boolean(onSelect) && item.selectable !== false;

          const rowClasses = classes(
            'relative col-span-3 grid grid-cols-subgrid items-center gap-x-3 rounded-md px-2 py-1.5 text-left transition-colors hover:bg-surface-muted',
            canSelect && classes('cursor-pointer', focusRing),
          );

          return canSelect && onSelect ? (
            <button
              key={item.key}
              type="button"
              onClick={() => onSelect(item.key)}
              onMouseEnter={() => setHoveredKey(item.key)}
              onMouseLeave={() => setHoveredKey(null)}
              className={rowClasses}
            >
              {rowContent}
            </button>
          ) : (
            <div
              key={item.key}
              onMouseEnter={() => setHoveredKey(item.key)}
              onMouseLeave={() => setHoveredKey(null)}
              className={rowClasses}
            >
              {rowContent}
            </div>
          );
        })}
      </div>

      {showSplit && (
        <div className="font-caption flex flex-wrap items-center gap-4 px-2 text-text-muted">
          <span className="flex items-center gap-1.5">
            <span className="inline-block h-2.5 w-4 rounded-xs bg-text" />
            <span>{primaryLabel}</span>
          </span>
          <span className="flex items-center gap-1.5">
            <span className="inline-block h-2.5 w-4 rounded-xs bg-text opacity-35" />
            <span>{secondaryLabel}</span>
          </span>
        </div>
      )}
    </div>
  );
}

/** A bar label, cut with "..." where it runs out of room, with the whole name in a tooltip. */
function BarItemName({ name }: { name: string }) {
  const ref = useRef<HTMLSpanElement>(null);
  const cut = useIsTextCut(ref, name);
  return (
    <TextTooltip content={name} disabled={!cut}>
      <span ref={ref} className="font-body min-w-0 truncate text-text">
        {name}
      </span>
    </TextTooltip>
  );
}
