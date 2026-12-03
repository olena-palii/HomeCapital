import { useRef, useState } from 'react';
import { Area, AreaChart, ResponsiveContainer, Tooltip as RechartsTooltip, XAxis, YAxis } from 'recharts';
import { countOf, formatAmount, formatCompactAmount, formatPercent, withSymbol } from '../../format/formatters';
import { classes, focusRing } from '../../styles/classes';
import { popupSpacing } from '../../styles/popups';
import { TextButton, Tooltip as TextTooltip, useIsTextCut } from '../base';
import { ChartTooltip } from './ChartTooltip';
import { ColorDot } from './ColorDot';

export type CategorySparklinePoint = {
  year: number;
  amount: number;
  partial?: boolean;
};

export type CategorySparklineItem = {
  /** Stable identifier passed back to `onSelect` when the card is clicked. */
  key: string;
  name: string;
  color: string;
  points: CategorySparklinePoint[];
  growthPercent: number | null;
  firstYear: number;
  firstAmount: number;
  latestYear: number;
  latestAmount: number;
  /** Optional override for which direction of growth is favorable on this card; wins over the grid's `favorable`. */
  favorable?: 'up' | 'down';
};

export type CategorySparklineGridProps = {
  items: CategorySparklineItem[];
  selectedYear?: number;
  currencySymbol: string;
  initialLimit?: number;
  /** Which direction of growth is favorable: `'down'` for expenses (default), `'up'` for incomes. */
  favorable?: 'up' | 'down';
  onSelect?: (key: string) => void;
};

type SparklineDatum = CategorySparklinePoint & {
  solidAmount: number | null;
  partialAmount: number | null;
};

type DotProps = {
  cx?: number;
  cy?: number;
  payload?: SparklineDatum;
};

/** 3-column responsive grid of per-category multi-year sparkline cards. */
export function CategorySparklineGrid({
  items,
  selectedYear,
  currencySymbol,
  initialLimit,
  favorable = 'down',
  onSelect,
}: CategorySparklineGridProps) {
  const [expanded, setExpanded] = useState(false);
  const hasOverflow = initialLimit !== undefined && items.length > initialLimit;
  const visibleItems = expanded || !hasOverflow ? items : items.slice(0, initialLimit);

  return (
    <div className="flex flex-col gap-3">
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {visibleItems.map((item) => (
          <SparklineCard
            key={item.key}
            item={item}
            selectedYear={selectedYear}
            currencySymbol={currencySymbol}
            favorable={item.favorable ?? favorable}
            onSelect={onSelect ? () => onSelect(item.key) : undefined}
          />
        ))}
      </div>

      {hasOverflow && (
        <div>
          <TextButton onClick={() => setExpanded((prev) => !prev)}>
            {expanded ? `Show top ${initialLimit}` : `Show all ${countOf(items.length, 'category')}`}
          </TextButton>
        </div>
      )}
    </div>
  );
}

function SparklineCard({
  item,
  selectedYear,
  currencySymbol,
  favorable,
  onSelect,
}: {
  item: CategorySparklineItem;
  selectedYear?: number;
  currencySymbol: string;
  favorable: 'up' | 'down';
  onSelect?: () => void;
}) {
  const hasPartialEnd = item.points.length > 0 && Boolean(item.points[item.points.length - 1].partial);
  const hasNegative = item.points.some((point) => point.amount < 0);
  const chartData = buildChartData(item.points, hasPartialEnd);
  const growthText = formatGrowth(item.growthPercent);
  const growthTone =
    item.growthPercent === null
      ? ''
      : item.growthPercent > 0
        ? favorable === 'up'
          ? 'text-success'
          : 'text-danger'
        : item.growthPercent < 0
          ? favorable === 'up'
            ? 'text-danger'
            : 'text-success'
          : 'text-text-muted';

  const body = (
    <>
      <div className="flex items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2">
          <ColorDot color={item.color} />
          <CategoryName name={item.name} />
        </div>
        {growthText !== null && <span className={classes('font-numeric shrink-0', growthTone)}>{growthText}</span>}
      </div>

      <div className="h-[68px] w-full">
        {chartData.length > 0 && (
          <ResponsiveContainer width="100%" height={68}>
            <AreaChart data={chartData} margin={{ top: 6, right: 6, bottom: 4, left: 6 }}>
              <XAxis dataKey="year" hide />
              <YAxis hide domain={hasNegative ? ['auto', 'auto'] : [0, 'auto']} />
              <RechartsTooltip
                isAnimationActive={false}
                offset={popupSpacing.tooltipOffset}
                content={({ active, payload }) => {
                  const point = payload?.[0]?.payload as SparklineDatum | undefined;
                  if (!active || !point) return null;
                  return (
                    <ChartTooltip
                      title={point.partial ? `${point.year} (in progress)` : String(point.year)}
                      titleColor={item.color}
                      rows={[
                        {
                          label: item.name,
                          value: withSymbol(formatAmount(point.amount), currencySymbol),
                        },
                      ]}
                    />
                  );
                }}
              />
              <Area
                type="monotone"
                dataKey="solidAmount"
                stroke={item.color}
                strokeWidth={2}
                fill={item.color}
                fillOpacity={0.14}
                isAnimationActive={false}
                connectNulls={false}
                dot={(props: DotProps) => {
                  const { cx, cy, payload } = props;
                  if (cx === undefined || cy === undefined || !payload || payload.solidAmount === null) {
                    return <g key={`empty-solid-${payload?.year ?? 'none'}`} />;
                  }
                  const isSelected = payload.year === selectedYear;
                  return (
                    <circle
                      key={`solid-${payload.year}`}
                      cx={cx}
                      cy={cy}
                      r={isSelected ? 4 : 2}
                      fill={item.color}
                      stroke="none"
                    />
                  );
                }}
                activeDot={{ r: 4, fill: item.color, stroke: 'none' }}
              />
              {hasPartialEnd && (
                <Area
                  type="monotone"
                  dataKey="partialAmount"
                  stroke={item.color}
                  strokeWidth={2}
                  strokeDasharray="4 3"
                  fill="none"
                  isAnimationActive={false}
                  connectNulls={false}
                  dot={(props: DotProps) => {
                    const { cx, cy, payload } = props;
                    if (
                      cx === undefined ||
                      cy === undefined ||
                      !payload ||
                      payload.partialAmount === null ||
                      payload.solidAmount !== null
                    ) {
                      return <g key={`empty-partial-${payload?.year ?? 'none'}`} />;
                    }
                    const isSelected = payload.year === selectedYear;
                    return (
                      <circle
                        key={`partial-${payload.year}`}
                        cx={cx}
                        cy={cy}
                        r={isSelected ? 4 : 2}
                        fill={item.color}
                        stroke="none"
                      />
                    );
                  }}
                  activeDot={{ r: 4, fill: item.color, stroke: 'none' }}
                />
              )}
            </AreaChart>
          </ResponsiveContainer>
        )}
      </div>

      <div className="flex items-center justify-between gap-2 font-caption text-text-muted">
        <span>
          {item.firstYear}: {withSymbol(formatCompactAmount(item.firstAmount), currencySymbol)}
        </span>
        <span>
          {item.latestYear}: {withSymbol(formatCompactAmount(item.latestAmount), currencySymbol)}
        </span>
      </div>
    </>
  );

  if (onSelect) {
    return (
      <button
        type="button"
        onClick={onSelect}
        className={classes(
          'flex w-full cursor-pointer flex-col gap-2 rounded-lg border border-border bg-surface-muted p-3.5 text-left transition-colors hover:border-border-hover',
          focusRing,
        )}
      >
        {body}
      </button>
    );
  }

  return <div className="flex flex-col gap-2 rounded-lg border border-border bg-surface-muted p-3.5">{body}</div>;
}

function CategoryName({ name }: { name: string }) {
  const ref = useRef<HTMLSpanElement>(null);
  const cut = useIsTextCut(ref, name);
  return (
    <TextTooltip content={name} disabled={!cut}>
      <span ref={ref} className="font-label min-w-0 truncate text-heading">
        {name}
      </span>
    </TextTooltip>
  );
}

function buildChartData(points: CategorySparklinePoint[], hasPartialEnd: boolean): SparklineDatum[] {
  const lastIndex = points.length - 1;
  return points.map((point, index) => {
    const isLastPartial = hasPartialEnd && index === lastIndex;
    const isBridge = hasPartialEnd && index === lastIndex - 1;
    return {
      ...point,
      solidAmount: isLastPartial ? null : point.amount,
      partialAmount: isLastPartial || isBridge ? point.amount : null,
    };
  });
}

function formatGrowth(growthPercent: number | null): string | null {
  if (growthPercent === null) return null;
  const formatted = formatPercent(growthPercent);
  return growthPercent > 0 ? `+${formatted}` : formatted;
}
