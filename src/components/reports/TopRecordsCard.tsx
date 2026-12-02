import type { ReactNode } from 'react';
import { cutText, formatAmount, formatDate, withSymbol } from '../../format/formatters';
import { chartSeriesColors } from '../../styles/chart-colors';
import { EmptyState, Tooltip } from '../base';
import { ColorDot } from './ColorDot';

export type TopRecordItem = {
  /** Optional unique key when records come from multiple tables (defaults to `id`). */
  key?: string | number;
  id: number;
  date: string;
  description: string | null;
  category: string;
  color: string | null;
  originalAmount: number;
  originalCurrency: string;
  amount: number;
  /** Optional mark shown beside the title (e.g. a subscription icon for an expense, or a ticker badge for a dividend). */
  mark?: ReactNode;
};

export type TopRecordsCardProps = {
  items: TopRecordItem[];
  currency: string;
  currencySymbol: string;
  emptyText?: string;
};

/** Ranked list of largest individual records in the period. */
export function TopRecordsCard({ items, currency, currencySymbol, emptyText }: TopRecordsCardProps) {
  if (items.length === 0) {
    return <EmptyState text={emptyText ?? 'No records in this period'} />;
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
            key={item.key ?? item.id}
            className="flex min-w-fit items-center justify-between gap-4 rounded-md border border-border bg-surface-muted px-3 py-2 whitespace-nowrap"
          >
            <div className="flex items-start gap-2.5">
              <span className="font-numeric shrink-0 text-text-muted">{index + 1}.</span>
              <div className="flex flex-col gap-0.5">
                <div className="flex items-center gap-1.5">
                  <Tooltip content={rawLabel} disabled={!isCut}>
                    <span className="font-label whitespace-nowrap text-heading">{truncatedLabel}</span>
                  </Tooltip>
                  {item.mark}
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
