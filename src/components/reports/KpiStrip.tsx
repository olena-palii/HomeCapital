import type { ReactNode } from 'react';
import { ArrowDown, ArrowUp, Minus } from 'lucide-react';
import { formatAmount, formatCompactAmount, formatPercent, withSymbol } from '../../format/formatters';
import { classes } from '../../styles/classes';
import { TotalCard } from '../base';

export type KpiStripProps = {
  children: ReactNode;
};

/** Responsive 4-column grid container for report overview KPI cards, with the same least row height in every report. */
export function KpiStrip({ children }: KpiStripProps) {
  return (
    <div className="@container">
      {/* A row is as high as the card of two bars, so a strip without one is as high as the strips with it. */}
      <div className="grid auto-rows-[minmax(8.125rem,auto)] grid-cols-1 gap-3 @min-[30rem]:grid-cols-2 @min-[58rem]:grid-cols-4">
        {children}
      </div>
    </div>
  );
}

export type KpiTotalCardProps = {
  title: string;
  amount: number;
  currencySymbol: string;
  count: number;
  noun?: string;
  isPartial?: boolean;
  previousYear?: number;
  yoyPercent: number | null;
  /** Which direction of change is favorable: `'down'` for expenses (default), `'up'` for incomes. */
  favorable?: 'up' | 'down';
};

/** KPI card displaying a total amount, record count, and YoY delta colored by favorable direction. */
export function KpiTotalCard({
  title,
  amount,
  currencySymbol,
  count,
  noun,
  isPartial = false,
  previousYear,
  yoyPercent,
  favorable = 'down',
}: KpiTotalCardProps) {
  return (
    <TotalCard
      title={title}
      amount={amount}
      currencySymbol={currencySymbol}
      count={count}
      noun={noun}
      yoyPercent={yoyPercent}
      favorable={favorable}
      previousYear={previousYear}
      isPartial={isPartial}
    />
  );
}

export type KpiAverageCardProps = {
  title?: string;
  amount: number;
  wholeMonths: number;
  currencySymbol: string;
  footer?: ReactNode;
};

/** KPI card displaying the whole-month average with its divisor badge and an optional footer note. */
export function KpiAverageCard({
  title = 'Monthly Average',
  amount,
  wholeMonths,
  currencySymbol,
  footer,
}: KpiAverageCardProps) {
  return (
    <KpiCard
      title={title}
      badge={
        <span className="font-caption shrink-0 rounded-full bg-surface-subtle px-2 py-0.5 whitespace-nowrap text-text-secondary tabular-nums">
          ÷ {wholeMonths} mo.
        </span>
      }
    >
      <div className="font-display tabular-nums whitespace-nowrap text-heading">
        {withSymbol(formatAmount(amount), currencySymbol)}
      </div>
      {footer && <p className="font-caption mt-auto pt-1 whitespace-nowrap text-text-muted">{footer}</p>}
    </KpiCard>
  );
}

export type KpiSplitBar = {
  ariaLabel: string;
  leftLabel: string;
  leftAmount: number;
  /**
   * The share of the left part of the pair; `null` when it is below zero and has none. Above 100 the label shows it as
   * given and the bar is full.
   */
  leftPercent: number | null;
  leftColor: string;
  rightLabel: string;
  rightAmount: number;
  rightColor: string;
};

export type KpiSplitCardProps = {
  title: string;
  badge?: ReactNode;
  bars: KpiSplitBar[];
  currencySymbol: string;
  footer?: ReactNode;
  /** Number of grid columns the card spans on wider containers; defaults to 1. */
  span?: 1 | 2;
};

/**
 * The shares of a pair by the share of its first part: a part below zero has none, and the other is the whole, or
 * nothing when it is of nothing.
 */
function pairShares(left: number | null, rightAmount: number) {
  if (rightAmount < 0) return { left: left === null ? null : Math.max(0, Math.min(100, left)), right: null };
  if (left === null) return { left: null, right: rightAmount > 0 ? 100 : 0 };
  const clamped = Math.max(0, Math.min(100, left));
  return { left: clamped, right: Math.max(0, 100 - clamped) };
}

/** KPI card displaying one or more two-part split bars and an optional footer. */
export function KpiSplitCard({ title, badge, bars, currencySymbol, footer, span = 1 }: KpiSplitCardProps) {
  return (
    <KpiCard
      title={title}
      badge={badge}
      className={span === 2 ? 'min-w-[13rem] @min-[30rem]:col-span-2' : 'min-w-[13rem]'}
    >
      <div className="@container my-auto flex flex-col gap-3">
        {bars.map((bar) => {
          const shares = pairShares(bar.leftPercent, bar.rightAmount);
          return (
            <StructureBar
              key={bar.ariaLabel}
              ariaLabel={bar.ariaLabel}
              leftLabel={bar.leftLabel}
              leftAmount={bar.leftAmount}
              leftPercent={shares.left}
              leftLabelPercent={shares.left === null ? null : bar.leftPercent}
              leftColor={bar.leftColor}
              rightLabel={bar.rightLabel}
              rightAmount={bar.rightAmount}
              rightPercent={shares.right}
              rightColor={bar.rightColor}
              currencySymbol={currencySymbol}
            />
          );
        })}
      </div>
      {footer && <div className="font-caption mt-auto pt-1 text-text-muted">{footer}</div>}
    </KpiCard>
  );
}

function StructureBar({
  ariaLabel,
  leftLabel,
  leftAmount,
  leftPercent,
  leftLabelPercent,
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
  /** The width of the left part of the bar, 0 to 100. */
  leftPercent: number | null;
  /** The share the label shows: as given, also above 100. */
  leftLabelPercent: number | null;
  leftColor: string;
  rightLabel: string;
  rightAmount: number;
  rightPercent: number | null;
  rightColor: string;
  currencySymbol: string;
}) {
  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-0.5 font-caption tabular-nums">
        <span className="shrink-0 font-medium whitespace-nowrap text-heading">
          {leftLabel}{' '}
          {leftLabelPercent !== null && <span style={{ color: leftColor }}>{formatPercent(leftLabelPercent)}</span>}{' '}
          <span className="font-normal text-text-muted">
            ({withSymbol(formatCompactAmount(leftAmount), currencySymbol)})
          </span>
        </span>
        <span className="shrink-0 whitespace-nowrap text-text-muted">
          {rightLabel} {rightPercent === null ? '' : formatPercent(rightPercent)} (
          {withSymbol(formatCompactAmount(rightAmount), currencySymbol)})
        </span>
      </div>
      <div
        role="progressbar"
        aria-label={ariaLabel}
        aria-valuenow={leftPercent ?? 0}
        aria-valuemin={0}
        aria-valuemax={100}
        className="flex h-2 w-full overflow-hidden rounded-full bg-border"
      >
        <div style={{ width: `${leftPercent ?? 0}%`, backgroundColor: leftColor }} />
        <div style={{ width: `${rightPercent ?? 0}%`, backgroundColor: rightColor }} />
      </div>
    </div>
  );
}

export type KpiCardProps = {
  title: string;
  badge?: ReactNode;
  className?: string;
  children: ReactNode;
};

export function KpiCard({ title, badge, className, children }: KpiCardProps) {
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

export type KpiMetricCardProps = {
  title: string;
  amount: number;
  currencySymbol: string;
  badge?: ReactNode;
  yoyPercent?: number | null;
  previousYear?: number;
  isPartial?: boolean;
  /** Which direction of change is favorable: `'up'` (default) or `'down'`. */
  favorable?: 'up' | 'down';
  /** Optional right-side note on the footer line beside the YoY delta. */
  footerRight?: ReactNode;
  /** Optional left-side note on the footer line, in the place of the YoY delta when there is none. */
  footerLeft?: ReactNode;
};

/** KPI card displaying a primary amount, optional header badge, YoY delta, and optional footer note. */
export function KpiMetricCard({
  title,
  amount,
  currencySymbol,
  badge,
  yoyPercent = null,
  previousYear,
  isPartial = false,
  favorable = 'up',
  footerRight,
  footerLeft,
}: KpiMetricCardProps) {
  const tone =
    yoyPercent === null
      ? ''
      : yoyPercent === 0
        ? 'text-text-secondary'
        : (favorable === 'up' ? yoyPercent > 0 : yoyPercent < 0)
          ? 'text-success'
          : 'text-danger';
  const YoyIcon =
    yoyPercent !== null && yoyPercent > 0 ? ArrowUp : yoyPercent !== null && yoyPercent < 0 ? ArrowDown : Minus;
  const hasFooter = yoyPercent !== null || footerRight !== undefined || footerLeft !== undefined;
  const renderedBadge =
    typeof badge === 'string' ? (
      <span className="font-caption shrink-0 whitespace-nowrap text-text-muted tabular-nums">{badge}</span>
    ) : (
      badge
    );

  return (
    <KpiCard title={title} className="min-h-32 min-w-0" badge={renderedBadge}>
      <div
        className={classes('font-display tabular-nums whitespace-nowrap', amount < 0 ? 'text-danger' : 'text-heading')}
      >
        {withSymbol(formatAmount(amount), currencySymbol)}
      </div>
      {hasFooter && (
        <div className="mt-auto flex items-center justify-between gap-2 pt-1 whitespace-nowrap">
          {yoyPercent !== null ? (
            <span className="inline-flex items-center gap-1 whitespace-nowrap">
              <span className={classes('font-caption inline-flex items-center gap-1 font-medium', tone)}>
                <YoyIcon className="size-3.5 shrink-0" aria-hidden />
                <span className="tabular-nums">{formatPercent(Math.abs(yoyPercent))}</span>
              </span>
              <span className="font-caption text-text-muted">
                {isPartial ? 'run-rate vs' : 'vs'} {previousYear ?? 'prev. year'}
              </span>
            </span>
          ) : (
            (footerLeft ?? <span />)
          )}
          {footerRight}
        </div>
      )}
    </KpiCard>
  );
}

export type KpiBurdenCardProps = {
  title: string;
  amount: number;
  grossIncome: number;
  currencySymbol: string;
  isPartial?: boolean;
  previousYear?: number;
  yoyPercent: number | null;
};

/** KPI card displaying a cost burden total, its share of all incomes, and cost-oriented YoY delta. */
export function KpiBurdenCard({
  title,
  amount,
  grossIncome,
  currencySymbol,
  isPartial = false,
  previousYear,
  yoyPercent,
}: KpiBurdenCardProps) {
  const grossShare = grossIncome > 0 ? (amount / grossIncome) * 100 : null;
  return (
    <KpiMetricCard
      title={title}
      amount={amount}
      currencySymbol={currencySymbol}
      badge={grossShare !== null ? `${formatPercent(grossShare)} of all incomes` : undefined}
      isPartial={isPartial}
      previousYear={previousYear}
      yoyPercent={yoyPercent}
      favorable="down"
    />
  );
}

export type KpiTaxesDueCardProps = {
  taxYear: number;
  due: number;
  paid: number;
  expected: number;
  currencySymbol: string;
};

/** KPI card displaying unpaid taxes for a tax year (`Settled` when nothing is due) and paid-of-expected summary. */
export function KpiTaxesDueCard({ taxYear, due, paid, expected, currencySymbol }: KpiTaxesDueCardProps) {
  const isSettled = due <= 0;
  return (
    <KpiCard
      title="Taxes Due"
      className="min-h-32 min-w-0"
      badge={
        <span className="font-caption shrink-0 whitespace-nowrap text-text-muted tabular-nums">{taxYear} tax year</span>
      }
    >
      <div
        className={classes('font-display tabular-nums whitespace-nowrap', isSettled ? 'text-success' : 'text-heading')}
      >
        {isSettled ? 'Settled' : withSymbol(formatAmount(due), currencySymbol)}
      </div>
      <div className="font-caption mt-auto pt-1 text-text-muted tabular-nums">
        {withSymbol(formatCompactAmount(paid), currencySymbol)} paid of{' '}
        {withSymbol(formatCompactAmount(expected), currencySymbol)} expected
      </div>
    </KpiCard>
  );
}
