import { tooltipBox } from '../../styles/classes';
import { ColorDot } from './ColorDot';

export type ChartTooltipRow = {
  /** Color of the 8px dot before the row; no dot without it. */
  color?: string;
  label: string;
  /** Already formatted, for example `1,234.56 EUR`. */
  value: string;
};

export type ChartTooltipProps = {
  title: string;
  /** Color of a dot before the title, for example the slice of a donut. */
  titleColor?: string;
  rows: ChartTooltipRow[];
};

/** The tooltip of every chart ([user-interface.md 4.7](../../../docs/design/user-interface.md#chart-tooltip)). */
export function ChartTooltip({ title, titleColor, rows }: ChartTooltipProps) {
  return (
    <div className={tooltipBox}>
      <p className="flex items-center gap-1.5 font-semibold">
        {titleColor && <ColorDot color={titleColor} />}
        <span>{title}</span>
      </p>
      <ul>
        {rows.map((row) => (
          <li key={row.label} className="flex items-center gap-1.5">
            {row.color && <ColorDot color={row.color} />}
            <span>
              {row.label}: {row.value}
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}
