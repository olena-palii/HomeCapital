import { useState } from 'react';
import {
  CartesianGrid,
  Line,
  LineChart as RechartsLineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { formatAmount, formatCompactAmount, withSymbol } from '../../format/formatters';
import { popupSpacing } from '../../styles/popups';
import { ChartTooltip } from './ChartTooltip';
import { ToggleButton } from '../base';

export type ChartLine = {
  /** Key of the line's value in `ChartPoint.values`. */
  key: string;
  name: string;
  color: string;
  dashed?: boolean;
};

export type ChartPoint = {
  /** Label on the X axis and the tooltip title, for example the year. */
  label: string;
  values: Record<string, number>;
};

export type LineChartProps = {
  /** In legend order. */
  lines: ChartLine[];
  points: ChartPoint[];
  /** Currency symbol for the tooltip amounts, for example `€`. */
  currencySymbol: string;
};

/** Lines over the points with a legend that shows and hides them ([user-interface.md 6.1](../../../docs/design/user-interface.md#expense-history-line-chart)). */
export function LineChart({ lines, points, currencySymbol }: LineChartProps) {
  const [hidden, setHidden] = useState<ReadonlySet<string>>(new Set());
  const visible = lines.filter((line) => !hidden.has(line.key));
  const toggle = (key: string, shown: boolean) =>
    setHidden((current) => {
      const next = new Set(current);
      if (shown) next.delete(key);
      else next.add(key);
      return next;
    });
  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap gap-2">
        {lines.map((line) => (
          <ToggleButton
            key={line.key}
            pressed={!hidden.has(line.key)}
            onPressedChange={(pressed) => toggle(line.key, pressed)}
            icon={<LineSample line={line} />}
          >
            {line.name}
          </ToggleButton>
        ))}
      </div>
      <ResponsiveContainer width="100%" height={320}>
        <RechartsLineChart data={points}>
          <CartesianGrid stroke="var(--color-border)" strokeOpacity={0.6} strokeDasharray="3 3" />
          <XAxis dataKey="label" stroke="var(--color-border)" tick={axisTick} tickLine={false} />
          <YAxis
            stroke="var(--color-border)"
            tick={axisTick}
            tickLine={false}
            tickFormatter={(value: number) => formatCompactAmount(value)}
          />
          <Tooltip
            isAnimationActive={false}
            offset={popupSpacing.tooltipOffset}
            cursor={{ stroke: 'var(--color-border)' }}
            content={({ active, label }) => {
              const point = points.find((candidate) => candidate.label === label);
              if (!active || !point || visible.length === 0) return null;
              return (
                <ChartTooltip
                  title={point.label}
                  rows={visible.map((line) => ({
                    color: line.color,
                    label: line.name,
                    value: withSymbol(formatAmount(point.values[line.key]), currencySymbol),
                  }))}
                />
              );
            }}
          />
          {visible.map((line) => (
            <Line
              key={line.key}
              dataKey={(point: ChartPoint) => point.values[line.key]}
              name={line.name}
              type="linear"
              stroke={line.color}
              strokeWidth={2}
              strokeDasharray={line.dashed ? '6 4' : undefined}
              dot={{ r: 3, fill: line.color, stroke: 'none' }}
              activeDot={{ r: 4.5, fill: line.color, stroke: 'none' }}
              isAnimationActive={false}
            />
          ))}
        </RechartsLineChart>
      </ResponsiveContainer>
    </div>
  );
}

/** Axis labels: Caption, `text-muted`. */
const axisTick = { fill: 'var(--color-text-muted)', fontSize: 12 };

/** 18px of a line in its color and dash, for its legend button. */
function LineSample({ line }: { line: ChartLine }) {
  return (
    <svg width={18} height={6} aria-hidden="true">
      <line
        x1={0}
        y1={3}
        x2={18}
        y2={3}
        stroke={line.color}
        strokeWidth={2}
        strokeDasharray={line.dashed ? '4 3' : undefined}
      />
    </svg>
  );
}
