import { CircleDollarSign } from 'lucide-react';
import { cutText, formatAmount, formatDate, withSymbol } from '../../format/formatters';
import { chartSeriesColors } from '../../styles/chart-colors';
import { EmptyState, Tooltip } from '../base';
import { ColorDot } from './ColorDot';

export type TopExpenseItem = {
  id: number;
  date: string;
  description: string | null;
  category: string;
  color: string | null;
  originalAmount: number;
  originalCurrency: string;
  amount: number;
  subscription?: boolean;
};

export type TopExpensesCardProps = {
  items: TopExpenseItem[];
  currency: string;
  currencySymbol: string;
  emptyText?: string;
};

/** Ranked list of largest individual expenses in the period. */
export function TopExpensesCard({ items, currency, currencySymbol, emptyText }: TopExpensesCardProps) {
  if (items.length === 0) {
    return <EmptyState text={emptyText ?? 'No expenses in this period'} />;
  }

  return (
    <ol className="flex min-w-fit flex-col gap-2">
      {items.map((item, index) => {
        const rawLabel = item.description?.trim() ? item.description.trim() : item.category;
        const truncatedLabel = cutText(rawLabel);
        const isCut = truncatedLabel !== rawLabel;
        const isForeign = item.originalCurrency !== currency;

        return (
          <li
            key={item.id}
            className="flex min-w-fit items-center justify-between gap-4 rounded-md border border-border bg-surface-muted px-3 py-2 whitespace-nowrap"
          >
            <div className="flex items-start gap-2.5">
              <span className="font-numeric shrink-0 text-text-muted">{index + 1}.</span>
              <div className="flex flex-col gap-0.5">
                <div className="flex items-center gap-1.5">
                  <Tooltip content={rawLabel} disabled={!isCut}>
                    <span className="font-label whitespace-nowrap text-heading">{truncatedLabel}</span>
                  </Tooltip>
                  {item.subscription && (
                    <Tooltip content="Subscription">
                      <CircleDollarSign
                        role="img"
                        aria-label="Subscription"
                        className="inline-block size-3.5 shrink-0"
                        style={{ color: chartSeriesColors.subscription }}
                      />
                    </Tooltip>
                  )}
                </div>
                <div className="flex items-center gap-1.5 font-caption whitespace-nowrap text-text-muted">
                  <ColorDot color={item.color ?? chartSeriesColors.other} />
                  <span>{item.category}</span>
                  <span aria-hidden="true">·</span>
                  <span>{formatDate(item.date)}</span>
                </div>
              </div>
            </div>

            <div className="flex shrink-0 flex-col items-end whitespace-nowrap">
              <span className="font-numeric font-semibold text-heading">
                {withSymbol(formatAmount(item.amount), currencySymbol)}
              </span>
              {isForeign && (
                <span className="font-caption text-text-muted">
                  {withSymbol(formatAmount(item.originalAmount), item.originalCurrency)}
                </span>
              )}
            </div>
          </li>
        );
      })}
    </ol>
  );
}
