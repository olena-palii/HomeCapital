import type { ReactNode } from 'react';
import { formatAmount, formatCompactAmount, formatPercent, withSymbol } from '../../format/formatters';
import { classes } from '../../styles/classes';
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

/** Overview KPI strip: Total Expenses, Monthly Average, and a 2-column Spending Structure card. */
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

  const clampedMandatory = Math.max(0, Math.min(100, mandatoryPercent));
  const clampedRegular = Math.max(0, Math.min(100, regularPercent));

  return (
    <div className="@container">
      <div className="grid grid-cols-1 gap-3 @min-[30rem]:grid-cols-2 @min-[58rem]:grid-cols-4">
        <TotalCard
          title="Total Expenses"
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

        <KpiCard title="Spending Structure" className="min-w-[13rem] @min-[30rem]:col-span-2">
          <div className="@container my-auto flex flex-col gap-3">
            <StructureBar
              ariaLabel="Mandatory Share"
              leftLabel="Mandatory"
              leftAmount={mandatory}
              leftPercent={clampedMandatory}
              leftColor={chartSeriesColors.mandatory}
              rightLabel="Optional"
              rightAmount={nonMandatory}
              rightPercent={Math.max(0, 100 - clampedMandatory)}
              rightColor={chartSeriesColors.nonMandatory}
              currencySymbol={currencySymbol}
            />

            <StructureBar
              ariaLabel="Regular Share"
              leftLabel="Regular"
              leftAmount={regular}
              leftPercent={clampedRegular}
              leftColor={chartSeriesColors.regular}
              rightLabel="One-off"
              rightAmount={nonRegular}
              rightPercent={Math.max(0, 100 - clampedRegular)}
              rightColor={chartSeriesColors.nonRegular}
              currencySymbol={currencySymbol}
            />
          </div>
        </KpiCard>
      </div>
    </div>
  );
}

function StructureBar({
  ariaLabel,
  leftLabel,
  leftAmount,
  leftPercent,
  leftColor,
  rightLabel,
  rightAmount,
  rightPercent,
  rightColor,
  currencySymbol,
}: {
  ariaLabel: string;
  leftLabel: string;
  leftAmount: number;
  leftPercent: number;
  leftColor: string;
  rightLabel: string;
  rightAmount: number;
  rightPercent: number;
  rightColor: string;
  currencySymbol: string;
}) {
  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex items-center justify-between gap-4 font-caption tabular-nums">
        <span className="shrink-0 font-medium whitespace-nowrap text-heading">
          {leftLabel} <span style={{ color: leftColor }}>{formatPercent(leftPercent)}</span>{' '}
          <span className="font-normal text-text-muted">
            ({withSymbol(formatCompactAmount(leftAmount), currencySymbol)})
          </span>
        </span>
        <span className="hidden shrink-0 whitespace-nowrap text-text-muted @min-[22rem]:inline">
          {rightLabel} {formatPercent(rightPercent)} ({withSymbol(formatCompactAmount(rightAmount), currencySymbol)})
        </span>
      </div>
      <div
        role="progressbar"
        aria-label={ariaLabel}
        aria-valuenow={leftPercent}
        aria-valuemin={0}
        aria-valuemax={100}
        className="flex h-2 w-full overflow-hidden rounded-full bg-border"
      >
        <div style={{ width: `${leftPercent}%`, backgroundColor: leftColor }} />
        <div style={{ width: `${rightPercent}%`, backgroundColor: rightColor }} />
      </div>
    </div>
  );
}

function KpiCard({
  title,
  badge,
  className,
  children,
}: {
  title: string;
  badge?: ReactNode;
  className?: string;
  children: ReactNode;
}) {
  return (
    <div
      className={classes(
        'flex flex-col gap-2 rounded-lg border border-border bg-surface-muted p-4',
        className?.includes('min-w-') ? '' : 'min-w-fit',
        className,
      )}
    >
      <div className="flex items-center justify-between gap-2">
        <span className="font-caption whitespace-nowrap text-text-muted">{title}</span>
        {badge}
      </div>
      {children}
    </div>
  );
}
