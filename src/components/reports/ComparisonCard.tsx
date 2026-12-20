import { formatAmount, formatCompactAmount, formatPercent, withSymbol } from '../../format/formatters';
import { classes } from '../../styles/classes';
import { KpiCard } from './KpiStrip';

export type ComparisonCardProps = {
  title: string;
  yearA?: number;
  yearB?: number;
  valueA: number | string;
  valueB: number | string;
  diff: number | null;
  percent?: number | null;
  currencySymbol?: string;
  diffText?: string;
  favorable?: 'up' | 'down';
};

function formatSideValue(value: number | string, currencySymbol?: string): string {
  if (typeof value === 'string') return value;
  const formatted = formatCompactAmount(value);
  return currencySymbol ? withSymbol(formatted, currencySymbol) : formatted;
}

function formatSignedDiff(diff: number, currencySymbol?: string): string {
  const isZero = Math.abs(diff) < 0.005;
  const absVal = Math.abs(diff);
  const absFormatted = currencySymbol ? withSymbol(formatAmount(absVal), currencySymbol) : formatAmount(absVal);
  if (isZero) return absFormatted;
  return `${diff > 0 ? '+' : '-'}${absFormatted}`;
}

function formatSignedPercent(percent: number): string {
  if (Math.abs(percent) < 0.05) return formatPercent(0);
  return `${percent > 0 ? '+' : '-'}${formatPercent(Math.abs(percent))}`;
}

export function ComparisonCard({
  title,
  valueA,
  valueB,
  diff,
  percent = null,
  currencySymbol,
  diffText,
  favorable = 'up',
}: ComparisonCardProps) {
  const isZero = diff === null ? true : Math.abs(diff) < 0.005;
  const isUp = diff !== null && !isZero && diff > 0;
  const isDown = diff !== null && !isZero && diff < 0;
  const isFavorable = (isUp && favorable === 'up') || (isDown && favorable === 'down');

  const textTone = isZero ? 'text-text-secondary' : isFavorable ? 'text-success' : 'text-danger';
  const badgeTone = isZero
    ? 'bg-surface-subtle text-text-secondary'
    : isFavorable
      ? 'bg-success-soft text-success-text'
      : 'bg-danger-soft text-danger-text';

  return (
    <KpiCard
      title={title}
      className="min-h-32 min-w-0"
      badge={
        percent !== null && percent !== undefined ? (
          <span
            className={classes('font-caption shrink-0 rounded-full px-2 py-0.5 font-medium tabular-nums', badgeTone)}
          >
            {formatSignedPercent(percent)}
          </span>
        ) : undefined
      }
    >
      <div className={classes('font-display whitespace-nowrap tabular-nums', textTone)}>
        {diff === null ? '—' : (diffText ?? formatSignedDiff(diff, currencySymbol))}
      </div>
      <div className="font-caption mt-auto pt-1 whitespace-nowrap text-text-muted tabular-nums">
        {formatSideValue(valueA, currencySymbol)} → {formatSideValue(valueB, currencySymbol)}
      </div>
    </KpiCard>
  );
}
