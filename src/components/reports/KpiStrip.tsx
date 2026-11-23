import type { ReactNode } from 'react';
import { formatAmount, formatCompactAmount, formatPercent, withSymbol } from '../../format/formatters';
import { chartSeriesColors } from '../../styles/chart-colors';
import { TotalCard } from './TotalCard';

export type KpiStripProps = {
  total: number;
  count: number;
  isPartial: boolean;
  previousYear?: number;
  yoyPercent: number | null;
  monthlyAverage: number;
  wholeMonths: number;
  annualizedTotal: number | null;
  mandatory: number;
  mandatoryPercent: number;
  nonMandatory: number;
  regular: number;
  regularPercent: number;
  nonRegular: number;
  currencySymbol: string;
};

/** 4-card overview KPI strip showing spending total, monthly run-rate, mandatory share, and regular share. */
export function KpiStrip({
  total,
  count,
  isPartial,
  previousYear,
  yoyPercent,
  monthlyAverage,
  wholeMonths,
  annualizedTotal,
  mandatory,
  mandatoryPercent,
  nonMandatory,
  regular,
  regularPercent,
  nonRegular,
  currencySymbol,
}: KpiStripProps) {
  const monthlyFooter =
    isPartial && annualizedTotal !== null
      ? `Projected full year: ${withSymbol(formatCompactAmount(annualizedTotal), currencySymbol)}`
      : count > 0
        ? `Avg per expense: ${withSymbol(formatAmount(total / count), currencySymbol)}`
        : null;

  return (
    <div className="@container">
      <div className="grid grid-cols-1 gap-3 @min-[30rem]:grid-cols-2 @min-[58rem]:grid-cols-4">
        <TotalCard
          title={isPartial ? 'YTD Total Expenses' : 'Total Expenses'}
          amount={total}
          currencySymbol={currencySymbol}
          count={count}
          yoyPercent={yoyPercent}
          previousYear={previousYear}
          isPartial={isPartial}
        />

        <KpiCard
          title="Monthly Average"
          badge={
            <span className="font-caption shrink-0 rounded-full bg-surface-subtle px-2 py-0.5 whitespace-nowrap text-text-secondary tabular-nums">
              ÷ {wholeMonths} mo.
            </span>
          }
        >
          <div className="font-display tabular-nums whitespace-nowrap text-heading">
            {withSymbol(formatAmount(monthlyAverage), currencySymbol)}
          </div>
          {monthlyFooter && (
            <p className="font-caption mt-auto pt-1 whitespace-nowrap text-text-muted">{monthlyFooter}</p>
          )}
        </KpiCard>

        <ShareKpiCard
          title="Mandatory Share"
          amount={mandatory}
          percent={mandatoryPercent}
          color={chartSeriesColors.mandatory}
          leftLabel="Mandatory"
          rightLabel={`Optional: ${withSymbol(formatCompactAmount(nonMandatory), currencySymbol)}`}
          currencySymbol={currencySymbol}
        />

        <ShareKpiCard
          title="Regular Share"
          amount={regular}
          percent={regularPercent}
          color={chartSeriesColors.regular}
          leftLabel="Regular"
          rightLabel={`One-off: ${withSymbol(formatCompactAmount(nonRegular), currencySymbol)}`}
          currencySymbol={currencySymbol}
        />
      </div>
    </div>
  );
}

function KpiCard({ title, badge, children }: { title: string; badge?: ReactNode; children: ReactNode }) {
  return (
    <div className="flex min-w-fit flex-col gap-2 rounded-lg border border-border bg-surface-muted p-4">
      <div className="flex items-center justify-between gap-2">
        <span className="font-caption whitespace-nowrap text-text-muted">{title}</span>
        {badge}
      </div>
      {children}
    </div>
  );
}

type ShareKpiCardProps = {
  title: string;
  amount: number;
  percent: number;
  color: string;
  leftLabel: string;
  rightLabel: string;
  currencySymbol: string;
};

function ShareKpiCard({ title, amount, percent, color, leftLabel, rightLabel, currencySymbol }: ShareKpiCardProps) {
  const clamped = Math.max(0, Math.min(100, percent));
  return (
    <KpiCard
      title={title}
      badge={
        <span className="font-caption shrink-0 rounded-full bg-surface-subtle px-2 py-0.5 font-medium whitespace-nowrap text-text-secondary tabular-nums">
          {formatPercent(percent)}
        </span>
      }
    >
      <div className="font-title tabular-nums whitespace-nowrap text-heading">
        {withSymbol(formatAmount(amount), currencySymbol)}
      </div>
      <div
        role="progressbar"
        aria-label={title}
        aria-valuenow={clamped}
        aria-valuemin={0}
        aria-valuemax={100}
        className="h-1.5 w-full overflow-hidden rounded-full bg-border"
      >
        <div className="h-full rounded-full" style={{ width: `${clamped}%`, backgroundColor: color }} />
      </div>
      <div className="font-caption mt-auto flex items-center justify-between gap-2 text-text-muted">
        <span className="whitespace-nowrap">{leftLabel}</span>
        <span className="whitespace-nowrap">{rightLabel}</span>
      </div>
    </KpiCard>
  );
}
