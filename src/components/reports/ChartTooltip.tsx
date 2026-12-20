import { tooltipBox } from '../../styles/classes';
import { ColorDot } from './ColorDot';

export type ChartTooltipRow = {
  color?: string;
  label: string;
  value: string;
};

export type ChartTooltipProps = {
  title: string;
  titleColor?: string;
  rows: ChartTooltipRow[];
};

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
