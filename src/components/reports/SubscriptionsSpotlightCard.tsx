import { formatAmount, formatCompactAmount, formatPercent, withSymbol } from '../../format/formatters';
import { chartSeriesColors } from '../../styles/chart-colors';
import { EmptyState, TextButton } from '../base';
import { TopExpensesCard } from './TopExpensesCard';
import type { TopExpenseItem } from './TopExpensesCard';

export type SubscriptionsSpotlightCardProps = {
  total: number;
  monthlyAverage: number;
  annualizedTotal: number | null;
  isPartial: boolean;
  mandatory: number;
  nonMandatory: number;
  /** The share of the mandatory subscriptions; `null` when they are below zero and have none. */
  mandatoryPercent: number | null;
  items: TopExpenseItem[];
  currency: string;
  currencySymbol: string;
  onOpenSubscriptions?: () => void;
};

/** Insights spotlight card showing total subscriptions, monthly average, essential/optional mix, and top charges. */
export function SubscriptionsSpotlightCard({
  total,
  monthlyAverage,
  annualizedTotal,
  isPartial,
  mandatory,
  nonMandatory,
  mandatoryPercent,
  items,
  currency,
  currencySymbol,
  onOpenSubscriptions,
}: SubscriptionsSpotlightCardProps) {
  if (total <= 0 && items.length === 0) {
    return (
      <div className="flex min-h-45 items-center justify-center">
        <EmptyState text="No subscription expenses in this period" className="flex-1" />
      </div>
    );
  }

  // A part below zero has no share, and the other is the whole.
  const mandatoryClamped = mandatoryPercent === null ? null : Math.max(0, Math.min(100, mandatoryPercent));
  const optionalPercent =
    nonMandatory < 0
      ? null
      : mandatoryClamped === null
        ? nonMandatory > 0
          ? 100
          : 0
        : Math.max(0, 100 - mandatoryClamped);
  const shareText = (share: number | null) => (share === null ? '' : ` (${formatPercent(share)})`);

  return (
    <div className="flex flex-col gap-4">
      <div className="grid grid-cols-[repeat(auto-fit,minmax(8.5rem,1fr))] gap-2.5">
        <div className="min-w-fit rounded-md border border-border bg-surface-muted p-3">
          <div className="font-caption whitespace-nowrap text-text-muted">
            {isPartial ? 'Annualized' : 'Total Subscriptions'}
          </div>
          <div className="font-heading font-numeric mt-0.5 whitespace-nowrap text-heading">
            {withSymbol(
              formatCompactAmount(isPartial && annualizedTotal !== null ? annualizedTotal : total),
              currencySymbol,
            )}
          </div>
        </div>

        <div className="min-w-fit rounded-md border border-border bg-surface-muted p-3">
          <div className="font-caption whitespace-nowrap text-text-muted">Monthly Average</div>
          <div className="font-heading font-numeric mt-0.5 whitespace-nowrap text-heading">
            ≈ {withSymbol(formatCompactAmount(monthlyAverage), currencySymbol)}/mo
          </div>
        </div>
      </div>

      <div className="flex flex-col gap-1.5">
        <div className="flex flex-wrap items-center justify-between gap-2 font-caption text-text-muted tabular-nums">
          <span>
            Mandatory:{' '}
            <strong className="font-medium text-heading">
              {withSymbol(formatAmount(mandatory), currencySymbol)}
              {shareText(mandatoryClamped)}
            </strong>
          </span>
          <span>
            Optional:{' '}
            <strong className="font-medium text-heading">
              {withSymbol(formatAmount(nonMandatory), currencySymbol)}
              {shareText(optionalPercent)}
            </strong>
          </span>
        </div>
        <div className="flex h-2 w-full overflow-hidden rounded-full bg-border">
          <div style={{ width: `${mandatoryClamped ?? 0}%`, backgroundColor: chartSeriesColors.mandatory }} />
          <div style={{ width: `${optionalPercent ?? 0}%`, backgroundColor: chartSeriesColors.subscription }} />
        </div>
      </div>

      {items.length > 0 && (
        <TopExpensesCard
          items={items}
          currency={currency}
          currencySymbol={currencySymbol}
          emptyText="No subscription expenses in this period"
        />
      )}

      {onOpenSubscriptions && (
        <div>
          <TextButton onClick={onOpenSubscriptions}>View in Data → Expenses</TextButton>
        </div>
      )}
    </div>
  );
}
