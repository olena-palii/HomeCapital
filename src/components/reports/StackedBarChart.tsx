import type { ReactNode } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  LabelList,
  ReferenceArea,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Tooltip as TextTooltip } from '../base';
import { formatAmount, formatCompactAmount, formatPercent, withSymbol } from '../../format/formatters';
import { classes, focusRing } from '../../styles/classes';
import { popupSpacing } from '../../styles/popups';
import { ChartTooltip, type ChartTooltipRow } from './ChartTooltip';

export type StackedBarSeries = {
  key: string;
  name: string;
  color: string;
};

export type StackedBarPoint = {
  key: string;
  label: string;
  values: Record<string, number>;
  total: number;
  partial?: boolean;
  future?: boolean;
  /** Optional dashed projection cap above the stacked bar (e.g. annualized YTD). */
  projectedTotal?: number | null;
  /** Optional badge label above the bar (e.g. "+7%"). */
  topLabel?: string;
  topLabelTone?: 'danger' | 'success' | 'muted';
  tooltipRows?: ChartTooltipRow[];
};

export type StackedBarChartProps = {
  series: StackedBarSeries[];
  points: StackedBarPoint[];
  currencySymbol: string;
  /** `'stacked'` (default) stacks series vertically; `'grouped'` places them side by side. */
  layout?: 'stacked' | 'grouped';
  /** When true, Y axis shows 0-100% instead of currency amounts. */
  percentAxis?: boolean;
  /** Optional dashed horizontal reference line (e.g. whole-month average). */
  referenceLine?: { value: number; label: string };
  /** Key of the highlighted bar (e.g. selected year or peak month). */
  highlightedKey?: string;
  /** Optional right-side summary note in the legend row (e.g. Peak month). */
  summaryNote?: ReactNode;
  onBarClick?: (point: StackedBarPoint) => void;
};

type ChartDatum = Record<string, unknown> & {
  key: string;
  label: string;
  __projectedDelta: number;
  __topLabel: string;
  __point: StackedBarPoint;
};

/** Stacked bar chart with optional reference line, highlight, and partial-year projection cap. */
export function StackedBarChart({
  series,
  points,
  currencySymbol,
  layout = 'stacked',
  percentAxis = false,
  referenceLine,
  highlightedKey,
  summaryNote,
  onBarClick,
}: StackedBarChartProps) {
  const isGrouped = layout === 'grouped';
  const hasNegative = !percentAxis && points.some((point) => series.some((item) => (point.values[item.key] ?? 0) < 0));
  const hasProjected = !isGrouped && points.some((point) => point.projectedTotal != null);
  const hasTopLabels = !isGrouped && points.some((point) => Boolean(point.topLabel));
  const showReferenceLine = Boolean(referenceLine && !percentAxis);
  const highlightedPoint = highlightedKey ? points.find((point) => point.key === highlightedKey) : undefined;

  const data: ChartDatum[] = points.map((point) => {
    const datum: ChartDatum = {
      ...point.values,
      key: point.key,
      label: point.label,
      __projectedDelta: point.projectedTotal != null ? Math.max(0, point.projectedTotal - point.total) : 0,
      __topLabel: point.topLabel ?? '',
      __point: point,
    };
    for (const item of series) {
      datum[`__s_${item.key}`] = point.values[item.key] ?? 0;
    }
    return datum;
  });

  const topBarKeyForPoint = (point: StackedBarPoint): string | null => {
    const delta = point.projectedTotal != null ? Math.max(0, point.projectedTotal - point.total) : 0;
    if (delta > 0) return '__projectedDelta';
    for (let i = series.length - 1; i >= 0; i -= 1) {
      if ((point.values[series[i].key] ?? 0) > 0) return series[i].key;
    }
    return null;
  };

  const handleBarClick = (_data: unknown, index: number) => {
    if (!onBarClick) return;
    const point = points[index];
    if (point && !point.future) onBarClick(point);
  };

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-2 font-caption text-text-muted">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
          {series.map((item) => (
            <span key={item.key} className="inline-flex items-center gap-1.5">
              <span
                className="size-2.5 shrink-0 rounded-xs"
                style={{ backgroundColor: item.color }}
                aria-hidden="true"
              />
              <span>{item.name}</span>
            </span>
          ))}
          {showReferenceLine && referenceLine && (
            <span className="inline-flex items-center gap-1.5">
              <svg width={18} height={6} aria-hidden="true">
                <line
                  x1={0}
                  y1={3}
                  x2={18}
                  y2={3}
                  stroke="var(--color-text)"
                  strokeWidth={1.5}
                  strokeDasharray="4 3"
                  strokeOpacity={0.7}
                />
              </svg>
              <span>{referenceLine.label}</span>
            </span>
          )}
          {hasProjected && (
            <TextTooltip content="When the current year is still in progress, the chart estimates what full-year spending would be at the current pace">
              <span tabIndex={0} className={classes('inline-flex items-center gap-1.5 rounded-sm', focusRing)}>
                <svg width={12} height={10} aria-hidden="true">
                  <rect
                    x={1}
                    y={1}
                    width={10}
                    height={8}
                    rx={1}
                    fill="transparent"
                    stroke="var(--color-text-muted)"
                    strokeWidth={1.5}
                    strokeDasharray="3 2"
                  />
                </svg>
                <span>Projected run-rate</span>
              </span>
            </TextTooltip>
          )}
        </div>
        {summaryNote && <div className="shrink-0">{summaryNote}</div>}
      </div>

      <ResponsiveContainer width="100%" height={280}>
        <BarChart
          key={`${layout}|${hasNegative ? 'sign' : 'pos'}|${series.map((item) => item.key).join('|')}`}
          data={data}
          stackOffset={hasNegative ? 'sign' : undefined}
          barGap={isGrouped ? 2 : undefined}
          barCategoryGap={isGrouped ? '24%' : undefined}
          margin={{ top: hasTopLabels ? 20 : 8, right: 8, left: 0, bottom: 0 }}
        >
          <CartesianGrid stroke="var(--color-border)" strokeOpacity={0.6} strokeDasharray="3 3" vertical={false} />
          {highlightedPoint && (
            <ReferenceArea
              x1={highlightedPoint.label}
              x2={highlightedPoint.label}
              fill="var(--color-surface-subtle)"
              fillOpacity={0.9}
            />
          )}
          <XAxis
            dataKey="label"
            stroke="var(--color-border)"
            tickLine={false}
            tick={(tickProps) => {
              const idx = typeof tickProps.index === 'number' ? tickProps.index : -1;
              const point = points[idx];
              const isHighlighted = Boolean(highlightedKey && point?.key === highlightedKey);
              return (
                <text
                  x={tickProps.x}
                  y={tickProps.y}
                  dy={12}
                  textAnchor="middle"
                  fill={isHighlighted ? 'var(--color-heading)' : 'var(--color-text-muted)'}
                  fontSize={12}
                  fontWeight={isHighlighted ? 600 : 400}
                  className="recharts-text recharts-cartesian-axis-tick-value"
                >
                  {tickProps.payload?.value}
                </text>
              );
            }}
          />
          <YAxis
            stroke="var(--color-border)"
            tick={axisTick}
            tickLine={false}
            domain={percentAxis ? [0, 100] : hasNegative ? ['auto', 'auto'] : [0, 'auto']}
            tickFormatter={(value: number) => (percentAxis ? `${Math.round(value)}%` : formatCompactAmount(value))}
          />
          {hasNegative && <ReferenceLine y={0} stroke="var(--color-border-strong)" />}
          <Tooltip
            isAnimationActive={false}
            offset={popupSpacing.tooltipOffset}
            cursor={{ fill: 'var(--color-surface-subtle)', fillOpacity: 0.6 }}
            content={({ active, payload, label }) => {
              const datum = payload?.[0]?.payload as ChartDatum | undefined;
              const point = datum?.__point ?? points.find((candidate) => candidate.label === label);
              if (!active || !point || point.future) return null;
              const title = point.partial ? `${point.label} (in progress)` : point.label;
              const rows =
                point.tooltipRows ??
                series.map((item) => ({
                  color: item.color,
                  label: item.name,
                  value: percentAxis
                    ? formatPercent(point.values[item.key] ?? 0)
                    : withSymbol(formatAmount(point.values[item.key] ?? 0), currencySymbol),
                }));
              return <ChartTooltip title={title} rows={rows} />;
            }}
          />
          {series.map((item) => (
            <Bar
              key={item.key}
              dataKey={`__s_${item.key}`}
              name={item.name}
              stackId={isGrouped ? undefined : 'a'}
              fill={item.color}
              isAnimationActive={false}
              onClick={onBarClick ? handleBarClick : undefined}
            >
              {points.map((point) => {
                const baseOpacity = point.future ? 0 : point.partial ? 0.55 : 1;
                return (
                  <Cell
                    key={point.key}
                    fill={item.color}
                    fillOpacity={baseOpacity}
                    cursor={onBarClick && !point.future ? 'pointer' : 'default'}
                  />
                );
              })}
              {hasTopLabels && (
                <LabelList
                  dataKey={(datum: ChartDatum) => (topBarKeyForPoint(datum.__point) === item.key ? datum.key : '')}
                  content={<TopBarLabel points={points} />}
                />
              )}
            </Bar>
          ))}
          {hasProjected && (
            <Bar
              dataKey="__projectedDelta"
              name="Projected run-rate"
              stackId="a"
              fill="transparent"
              stroke="var(--color-text-muted)"
              strokeWidth={1.5}
              strokeDasharray="4 3"
              isAnimationActive={false}
              onClick={onBarClick ? handleBarClick : undefined}
            >
              {data.map((datum) => {
                const delta = datum.__projectedDelta;
                return (
                  <Cell
                    key={datum.key}
                    fill="transparent"
                    stroke={delta > 0 ? 'var(--color-text-muted)' : 'none'}
                    strokeWidth={delta > 0 ? 1.5 : 0}
                    cursor={onBarClick && !datum.__point.future ? 'pointer' : 'default'}
                  />
                );
              })}
              {hasTopLabels && (
                <LabelList
                  dataKey={(datum: ChartDatum) =>
                    topBarKeyForPoint(datum.__point) === '__projectedDelta' ? datum.key : ''
                  }
                  content={<TopBarLabel points={points} />}
                />
              )}
            </Bar>
          )}
          {showReferenceLine && referenceLine && (
            <ReferenceLine
              y={referenceLine.value}
              stroke="var(--color-text)"
              strokeDasharray="5 4"
              strokeOpacity={0.7}
            />
          )}
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

/** Axis labels: Caption, `text-muted`. */
const axisTick = { fill: 'var(--color-text-muted)', fontSize: 12 };

function TopBarLabel({
  x,
  y,
  width,
  value,
  points,
}: {
  x?: number | string;
  y?: number | string;
  width?: number | string;
  value?: unknown;
  points: StackedBarPoint[];
}) {
  if (typeof value !== 'string' || !value) return null;
  const point = points.find((candidate) => candidate.key === value);
  if (!point?.topLabel) return null;
  const xNum = Number(x);
  const yNum = Number(y);
  const widthNum = Number(width);
  if (Number.isNaN(xNum) || Number.isNaN(yNum) || Number.isNaN(widthNum)) return null;
  return (
    <text
      x={xNum + widthNum / 2}
      y={yNum - 6}
      textAnchor="middle"
      fill={topLabelColor(point.topLabelTone)}
      fontSize={11}
      fontWeight={600}
    >
      {point.topLabel}
    </text>
  );
}

function topLabelColor(tone?: StackedBarPoint['topLabelTone']): string {
  if (tone === 'danger') return 'var(--color-danger)';
  if (tone === 'success') return 'var(--color-success)';
  return 'var(--color-text-muted)';
}
