import { formatAmount, formatCompactAmount, formatPercent, withSymbol } from '../../format/formatters';
import { chartSeriesColors } from '../../styles/chart-colors';
import { EmptyState, TextButton } from '../base';
import { TopRecordsCard } from './TopRecordsCard';
import type { TopRecordItem } from './TopRecordsCard';

export type PassiveIncomeSpotlightCardProps = {
  total: number;
  /** Share of passive income in total gross income; `null` when below zero. */
  sharePercent: number | null;
  monthlyAverage: number;
  annualizedTotal: number | null;
  isPartial: boolean;
  dividends: number;
  passiveIncomes: number;
  items: TopRecordItem[];
  currency: string;
  currencySymbol: string;
  onOpenPassive?: () => void;
  onOpenDividends?: () => void;
};

/** Computes two-part shares where a side below zero has no share and the other fills the bar if positive. */
function twoPartShares(left: number, right: number): { left: number | null; right: number | null } {
  if (left < 0 && right < 0) return { left: null, right: null };
  if (left < 0) return { left: null, right: right > 0 ? 100 : 0 };
  if (right < 0) return { left: left > 0 ? 100 : 0, right: null };
  const sum = left + right;
  if (sum <= 0) return { left: 0, right: 0 };
  const leftPct = (left / sum) * 100;
  return { left: leftPct, right: Math.max(0, 100 - leftPct) };
}

/** Insights spotlight card showing total passive income, monthly average, dividends vs passive incomes mix, and top payouts. */
export function PassiveIncomeSpotlightCard({
  total,
  sharePercent,
  monthlyAverage,
  annualizedTotal,
  isPartial,
  dividends,
  passiveIncomes,
  items,
  currency,
  currencySymbol,
  onOpenPassive,
  onOpenDividends,
}: PassiveIncomeSpotlightCardProps) {
  if (total <= 0 && items.length === 0) {
    return (
      <div className="flex min-h-45 items-center justify-center">
        <EmptyState text="No passive income in this period" className="flex-1" />
      </div>
    );
  }

  const mix = twoPartShares(dividends, passiveIncomes);
  const shareText = (share: number | null) => (share === null ? '' : ` (${formatPercent(share)})`);

  return (
    <div className="flex min-w-fit flex-col gap-4 rounded-lg border border-border bg-surface p-4">
      <div className="grid grid-cols-[repeat(auto-fit,minmax(10rem,1fr))] gap-3">
        <div className="min-w-fit rounded-md border border-border bg-surface-muted p-3">
          <div className="font-caption whitespace-nowrap text-text-muted">Total Passive Income</div>
          <div className="font-heading font-numeric mt-0.5 whitespace-nowrap text-heading">
            {withSymbol(formatAmount(total), currencySymbol)}
          </div>
          {sharePercent !== null && (
            <div className="font-caption mt-1 text-text-muted">{formatPercent(sharePercent)} of total incomes</div>
          )}
        </div>

        <div className="min-w-fit rounded-md border border-border bg-surface-muted p-3">
          <div className="font-caption whitespace-nowrap text-text-muted">Monthly Average</div>
          <div className="font-heading font-numeric mt-0.5 whitespace-nowrap text-heading">
            {withSymbol(formatAmount(monthlyAverage), currencySymbol)}
          </div>
          {isPartial && annualizedTotal !== null && (
            <div className="font-caption mt-1 text-text-muted">
              Projected full year: {withSymbol(formatCompactAmount(annualizedTotal), currencySymbol)}
            </div>
          )}
        </div>
      </div>

      <div className="flex flex-col gap-1.5">
        <div className="flex flex-wrap items-center justify-between gap-2 font-caption text-text-muted tabular-nums">
          <span>
            Dividends:{' '}
            <strong className="font-medium text-heading">
              {withSymbol(formatAmount(dividends), currencySymbol)}
              {shareText(mix.left)}
            </strong>
          </span>
          <span>
            Passive incomes:{' '}
            <strong className="font-medium text-heading">
              {withSymbol(formatAmount(passiveIncomes), currencySymbol)}
              {shareText(mix.right)}
            </strong>
          </span>
        </div>
        <div
          role="progressbar"
          aria-label="Dividends and passive incomes mix"
          aria-valuenow={Math.round(mix.left ?? 0)}
          aria-valuemin={0}
          aria-valuemax={100}
          className="flex h-2 w-full overflow-hidden rounded-full bg-border"
        >
          <div style={{ width: `${mix.left ?? 0}%`, backgroundColor: chartSeriesColors.dividends }} />
          <div style={{ width: `${mix.right ?? 0}%`, backgroundColor: chartSeriesColors.passiveIncomes }} />
        </div>
      </div>

      {items.length > 0 && (
        <div className="flex flex-col gap-2">
          <span className="font-overline text-text-secondary">Largest Passive Payouts</span>
          <TopRecordsCard
            items={items}
            currency={currency}
            currencySymbol={currencySymbol}
            emptyText="No passive income in this period"
          />
        </div>
      )}

      {(onOpenPassive || onOpenDividends) && (
        <div className="flex flex-wrap items-center gap-4">
          {onOpenPassive && <TextButton onClick={onOpenPassive}>View passive in Data → Incomes</TextButton>}
          {onOpenDividends && <TextButton onClick={onOpenDividends}>View in Data → Dividends</TextButton>}
        </div>
      )}
    </div>
  );
}
