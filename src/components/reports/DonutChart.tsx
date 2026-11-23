import { useRef, useState } from 'react';
import { Cell, Pie, PieChart, ResponsiveContainer, Tooltip } from 'recharts';
import { Tooltip as TextTooltip, useIsTextCut } from '../base';
import { formatAmount, formatCompactAmount, formatPercent, withSymbol } from '../../format/formatters';
import { classes, focusRing } from '../../styles/classes';
import { popupSpacing } from '../../styles/popups';
import { ChartTooltip } from './ChartTooltip';
import { ColorDot } from './ColorDot';

export type DonutSlice = {
  key: string;
  name: string;
  /** Every slice has a color; the page gives "Other" `chartSeriesColors.other`. */
  color: string;
  amount: number;
  /** Percentage of the total, 0–100. */
  share: number;
};

export type DonutChartProps = {
  /** In the order to draw, largest first, as the backend returns them. */
  slices: DonutSlice[];
  /** Total of every slice, from the backend. */
  total: number;
  /** Currency symbol for the center and the tooltip amounts, for example `€`. */
  currencySymbol: string;
  /** Hidden categories folded into the "Other" slice, largest first. */
  otherSlices?: DonutSlice[];
  /** Called when a non-Other slice or legend item is clicked. */
  onSelectSlice?: (key: string) => void;
};

/** Donut of amounts with a legend ([user-interface.md 6.1](../../../docs/design/user-interface.md#expenses-by-category-donut-chart)). */
export function DonutChart({ slices, total, currencySymbol, otherSlices, onSelectSlice }: DonutChartProps) {
  const [hoveredKey, setHoveredKey] = useState<string | null>(null);

  const hasOther = Boolean(otherSlices && otherSlices.length > 0);
  const hoveredSlice = hoveredKey !== null ? slices.find((slice) => slice.key === hoveredKey) : undefined;
  const labelFor = (slice: DonutSlice) =>
    slice.key === 'other' && hasOther ? `Other (${otherSlices!.length})` : slice.name;
  const isSliceInteractive = (slice: DonutSlice) => slice.key !== 'other' && Boolean(onSelectSlice);
  const handleSelect = (slice: DonutSlice) => {
    if (slice.key === 'other') return;
    onSelectSlice?.(slice.key);
  };

  return (
    <div className="@container">
      <div className="flex flex-col items-center gap-6 @min-[640px]:grid @min-[640px]:grid-cols-2">
        <div className="flex w-full justify-center">
          <div className="@container relative aspect-square w-[70%] max-w-65 min-w-45">
            <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
              {/* Drawn before the chart, so the tooltip covers it. About 11.7px on the smallest donut (180px) to 18px on the
                  largest (260px), so the longest text fits the hole also where glyph advances are rounded to whole pixels. */}
              <span className="font-numeric text-[clamp(11px,calc(7.875cqw-2.475px),18px)] whitespace-nowrap text-text">
                {withSymbol(formatCompactAmount(hoveredSlice ? hoveredSlice.amount : total), currencySymbol)}
              </span>
              <span className="font-caption text-text-muted">
                {formatPercent(hoveredSlice ? hoveredSlice.share : 100)}
              </span>
            </div>
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={slices}
                  dataKey="amount"
                  nameKey="name"
                  innerRadius="45%"
                  outerRadius="100%"
                  stroke="var(--color-surface)"
                  strokeWidth={slices.length > 1 ? 2 : 0}
                  isAnimationActive={false}
                  onMouseEnter={(_, index) => setHoveredKey(slices[index]?.key ?? null)}
                  onMouseLeave={() => setHoveredKey(null)}
                  onClick={(_, index) => {
                    const slice = slices[index];
                    if (slice) handleSelect(slice);
                  }}
                >
                  {slices.map((slice) => (
                    <Cell
                      key={slice.key}
                      fill={slice.color}
                      fillOpacity={hoveredKey !== null && hoveredKey !== slice.key ? 0.3 : 1}
                      className={isSliceInteractive(slice) ? 'cursor-pointer' : undefined}
                    />
                  ))}
                </Pie>
                <Tooltip
                  isAnimationActive={false}
                  offset={popupSpacing.tooltipOffset}
                  allowEscapeViewBox={{ x: true, y: true }}
                  content={({ active, payload }) => {
                    const slice = payload?.[0]?.payload as DonutSlice | undefined;
                    if (!active || !slice) return null;
                    return (
                      <ChartTooltip
                        title={labelFor(slice)}
                        titleColor={slice.color}
                        rows={[
                          { label: 'Amount', value: withSymbol(formatAmount(slice.amount), currencySymbol) },
                          { label: 'Share', value: formatPercent(slice.share) },
                        ]}
                      />
                    );
                  }}
                />
              </PieChart>
            </ResponsiveContainer>
          </div>
        </div>
        <div className="flex w-full flex-col gap-3">
          <ul className="grid w-full grid-cols-[repeat(2,minmax(0,1fr))] gap-x-6 gap-y-2">
            {slices.map((slice) => {
              const label = labelFor(slice);
              const interactive = isSliceInteractive(slice);
              const rowContent = (
                <>
                  <ColorDot color={slice.color} />
                  <LegendName name={label} />
                  <span className="font-numeric ml-auto shrink-0 text-text">
                    {withSymbol(formatCompactAmount(slice.amount), currencySymbol)}
                  </span>
                  <span className="font-numeric shrink-0 text-text-muted">{formatPercent(slice.share)}</span>
                </>
              );
              return (
                <li
                  key={slice.key}
                  className={classes(
                    'flex min-w-0 items-center',
                    hoveredKey !== null && hoveredKey !== slice.key && 'opacity-45',
                  )}
                  onMouseEnter={() => setHoveredKey(slice.key)}
                  onMouseLeave={() => setHoveredKey(null)}
                >
                  {interactive ? (
                    <button
                      type="button"
                      onClick={() => handleSelect(slice)}
                      className={classes(
                        'flex w-full min-w-0 cursor-pointer items-center gap-2 rounded-sm text-left',
                        focusRing,
                      )}
                    >
                      {rowContent}
                    </button>
                  ) : (
                    <div className="flex w-full min-w-0 items-center gap-2">{rowContent}</div>
                  )}
                </li>
              );
            })}
          </ul>
        </div>
      </div>
    </div>
  );
}

/** A legend name, cut with "..." where it runs out of room, with the whole name in a tooltip. */
function LegendName({ name }: { name: string }) {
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
