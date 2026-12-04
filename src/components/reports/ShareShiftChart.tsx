import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { formatPercent } from '../../format/formatters';
import { ChartTooltip } from './ChartTooltip';
import type { ChartTooltipRow } from './ChartTooltip';
import { ColorDot } from './ColorDot';

export type ShareShiftPart = {
  key: string;
  name: string;
  color: string;
  shareA: number;
  shareB: number;
  /** Shift in percentage points (`shareB - shareA`), or `null`. */
  shift: number | null;
};

export type ShareShiftChartProps = {
  yearA: number;
  yearB: number;
  parts: ShareShiftPart[];
};

type ShareRow = Record<string, string | number> & {
  side: 'a' | 'b';
  label: string;
};

/** Stacked 100% horizontal bar chart comparing structural shares between Year A and Year B. */
export function ShareShiftChart({ yearA, yearB, parts }: ShareShiftChartProps) {
  const rowA: ShareRow = { side: 'a', label: String(yearA) };
  const rowB: ShareRow = { side: 'b', label: String(yearB) };
  for (const part of parts) {
    rowA[part.key] = part.shareA;
    rowB[part.key] = part.shareB;
  }
  const data = [rowA, rowB];

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 font-caption text-text-muted">
        {parts.map((part) => (
          <span key={part.key} className="inline-flex items-center gap-1.5">
            <ColorDot color={part.color} />
            <span>{part.name}</span>
          </span>
        ))}
      </div>
      <div className="h-44 w-full">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart layout="vertical" data={data} margin={{ top: 8, right: 16, left: 0, bottom: 8 }}>
            <CartesianGrid strokeDasharray="3 3" stroke="var(--color-border)" strokeOpacity={0.6} horizontal={false} />
            <XAxis
              type="number"
              domain={[0, 100]}
              tickFormatter={(value) => formatPercent(Number(value))}
              tick={{ fill: 'var(--color-text-muted)', fontSize: 12 }}
              axisLine={{ stroke: 'var(--color-border)' }}
              tickLine={false}
            />
            <YAxis
              type="category"
              dataKey="label"
              width={52}
              tick={{ fill: 'var(--color-text)', fontSize: 12, fontWeight: 500 }}
              axisLine={{ stroke: 'var(--color-border)' }}
              tickLine={false}
            />
            <Tooltip
              cursor={{ fill: 'var(--color-border)', fillOpacity: 0.5 }}
              content={({ active, payload }) => {
                if (!active || !payload?.length) return null;
                const row = payload[0].payload as ShareRow;
                const rows: ChartTooltipRow[] = parts.map((part) => {
                  const share = Number(row[part.key] ?? 0);
                  return {
                    color: part.color,
                    label: part.name,
                    value: formatPercent(share),
                  };
                });
                return <ChartTooltip title={row.label} rows={rows} />;
              }}
            />
            {parts.map((part) => (
              <Bar
                key={part.key}
                dataKey={part.key}
                name={part.name}
                stackId="share"
                fill={part.color}
                barSize={32}
                isAnimationActive={false}
              />
            ))}
          </BarChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}
