import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  LabelList,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { formatAmount, formatCompactAmount, withSymbol } from '../../format/formatters';
import { popupSpacing } from '../../styles/popups';
import { ChartTooltip } from './ChartTooltip';
import type { ChartTooltipRow } from './ChartTooltip';

export type WaterfallStep = {
  key: string;
  label: string;
  /** Signed amount: positive for totals or additions, negative for deductions. */
  amount: number;
  /** `'total'` draws from zero and sets the running total; `'change'` hangs from the total before it. */
  kind: 'total' | 'change';
  color: string;
  /** Optional details line shown in the hover tooltip (e.g. "Incomes + Dividends"). */
  note?: string;
  /** Optional custom tooltip rows; defaults to the step amount and optional note. */
  tooltipRows?: ChartTooltipRow[];
};

export type WaterfallChartProps = {
  steps: WaterfallStep[];
  currencySymbol: string;
};

type WaterfallDatum = {
  key: string;
  label: string;
  range: [number, number];
  start: number;
  end: number;
  valueLabel: string;
  step: WaterfallStep;
};

function buildWaterfallData(steps: WaterfallStep[], currencySymbol: string): WaterfallDatum[] {
  let running = 0;
  return steps.map((step) => {
    const start = step.kind === 'total' ? 0 : running;
    const end = step.kind === 'total' ? step.amount : running + step.amount;
    running = end;
    const prefix = step.kind === 'change' && step.amount > 0 ? '+' : '';
    return {
      key: step.key,
      label: step.label,
      range: [Math.min(start, end), Math.max(start, end)],
      start,
      end,
      valueLabel: `${prefix}${withSymbol(formatCompactAmount(step.amount), currencySymbol)}`,
      step,
    };
  });
}

/** Waterfall bar chart where total steps start at zero and change steps hang from the running total before them. */
export function WaterfallChart({ steps, currencySymbol }: WaterfallChartProps) {
  const data = buildWaterfallData(steps, currencySymbol);

  const hasNegative = data.some((d) => d.range[0] < 0);

  return (
    <ResponsiveContainer width="100%" height={280}>
      <BarChart data={data} margin={{ top: 24, right: 8, left: 0, bottom: 0 }}>
        <CartesianGrid stroke="var(--color-border)" strokeOpacity={0.6} strokeDasharray="3 3" vertical={false} />
        <XAxis
          dataKey="label"
          stroke="var(--color-border)"
          tickLine={false}
          tick={(tickProps) => {
            const idx = typeof tickProps.index === 'number' ? tickProps.index : -1;
            const datum = data[idx];
            const isTotal = datum?.step.kind === 'total';
            return (
              <text
                x={tickProps.x}
                y={tickProps.y}
                dy={12}
                textAnchor="middle"
                fill={isTotal ? 'var(--color-heading)' : 'var(--color-text-muted)'}
                fontSize={12}
                fontWeight={isTotal ? 600 : 400}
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
          domain={hasNegative ? ['auto', 'auto'] : [0, 'auto']}
          tickFormatter={(value: number) => formatCompactAmount(value)}
        />
        {hasNegative && <ReferenceLine y={0} stroke="var(--color-border-strong)" />}
        <Tooltip
          isAnimationActive={false}
          offset={popupSpacing.tooltipOffset}
          cursor={{ fill: 'var(--color-surface-subtle)', fillOpacity: 0.6 }}
          content={({ active, payload }) => {
            const datum = payload?.[0]?.payload as WaterfallDatum | undefined;
            if (!active || !datum) return null;
            const { step } = datum;
            const rows: ChartTooltipRow[] = step.tooltipRows ?? [
              {
                color: step.color,
                label: step.kind === 'total' ? 'Total' : 'Flow',
                value: `${step.kind === 'change' && step.amount > 0 ? '+' : ''}${withSymbol(formatAmount(step.amount), currencySymbol)}`,
              },
              ...(step.note ? [{ label: 'Details', value: step.note }] : []),
            ];
            return <ChartTooltip title={step.label} titleColor={step.color} rows={rows} />;
          }}
        />
        <Bar dataKey="range" radius={[4, 4, 4, 4]} isAnimationActive={false} maxBarSize={72}>
          {data.map((datum) => (
            <Cell key={datum.key} fill={datum.step.color} />
          ))}
          <LabelList dataKey="key" content={<StepValueLabel data={data} />} />
        </Bar>
      </BarChart>
    </ResponsiveContainer>
  );
}

/** Axis labels: Caption, `text-muted`. */
const axisTick = { fill: 'var(--color-text-muted)', fontSize: 12 };

function StepValueLabel({
  x,
  y,
  width,
  value,
  data,
}: {
  x?: number | string;
  y?: number | string;
  width?: number | string;
  value?: unknown;
  data: WaterfallDatum[];
}) {
  if (typeof value !== 'string' || !value) return null;
  const datum = data.find((candidate) => candidate.key === value);
  if (!datum) return null;
  const xNum = Number(x);
  const yNum = Number(y);
  const widthNum = Number(width);
  if (Number.isNaN(xNum) || Number.isNaN(yNum) || Number.isNaN(widthNum)) return null;
  const fill =
    datum.step.amount < 0
      ? 'var(--color-danger)'
      : datum.step.kind === 'change' && datum.step.amount > 0
        ? 'var(--color-success)'
        : 'var(--color-heading)';
  return (
    <text x={xNum + widthNum / 2} y={yNum - 6} textAnchor="middle" fill={fill} fontSize={11} fontWeight={600}>
      {datum.valueLabel}
    </text>
  );
}
