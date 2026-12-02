import { ArrowDown, ArrowUp, Minus, TriangleAlert } from 'lucide-react';
import { agree, countOf, formatAmount, formatPercent, withSymbol } from '../../format/formatters';
import { classes, focusRing } from '../../styles/classes';
import { Tooltip } from './Tooltip';

export type TotalCardProps = {
  /** Card heading, e.g. "Total Expenses" or "Total Balances". */
  title: string;
  /** Total amount in the selected currency. */
  amount: number;
  /** Currency symbol, e.g. "€". */
  currencySymbol: string;
  /** Number of items included in the total, shown at the top-right. */
  count: number;
  /** Singular noun for the count badge and unconverted warning, e.g. "record", "balance". */
  noun?: string;
  /** Currency code (e.g. "EUR") used in the unconverted warning message. */
  currency?: string;
  /** Number of records that could not be converted and are excluded from the total. */
  unconverted?: number;
  /** Optional YoY percentage change shown below the amount. */
  yoyPercent?: number | null;
  /** Which direction of change is favorable: `'down'` for expenses (default), `'up'` for incomes. */
  favorable?: 'up' | 'down';
  /** Optional baseline year for the YoY comparison label. */
  previousYear?: number;
  /** Whether the period is still in progress (changes YoY label to "run-rate vs"). */
  isPartial?: boolean;
  /** Optional scope subtitle shown at the bottom of the card (e.g. "2025 · EUR · Converted currency"). */
  footer?: string;
  /** Optional layout classes (e.g. width or self-alignment when standalone). */
  className?: string;
};

/** Summary card displaying a total amount, item count at top-right, optional unconverted warning, and YoY delta or scope footer. */
export function TotalCard({
  title,
  amount,
  currencySymbol,
  count,
  noun = 'record',
  currency,
  unconverted = 0,
  yoyPercent = null,
  favorable = 'down',
  previousYear,
  isPartial = false,
  footer,
  className,
}: TotalCardProps) {
  const yoyTone =
    yoyPercent === null
      ? ''
      : yoyPercent > 0
        ? favorable === 'up'
          ? 'text-success'
          : 'text-danger'
        : yoyPercent < 0
          ? favorable === 'up'
            ? 'text-danger'
            : 'text-success'
          : 'text-text-secondary';
  const YoyIcon =
    yoyPercent !== null && yoyPercent > 0 ? ArrowUp : yoyPercent !== null && yoyPercent < 0 ? ArrowDown : Minus;

  const warningMessage =
    currency && unconverted > 0
      ? `${countOf(unconverted, noun)} could not be converted to ${currency} and ${agree('is', unconverted)} not included in the total.`
      : '';

  return (
    <div
      className={classes(
        'flex min-h-32 flex-col gap-2 rounded-lg border border-border bg-surface-muted p-4',
        className?.includes('min-w-') ? '' : 'min-w-fit',
        className,
      )}
    >
      <div className="flex items-center justify-between gap-4">
        <span className="font-caption whitespace-nowrap text-text-muted">{title}</span>
        <span className="font-caption shrink-0 whitespace-nowrap text-text-muted">{countOf(count, noun)}</span>
      </div>
      <div className="flex items-center gap-2">
        <div className="font-display tabular-nums whitespace-nowrap text-heading">
          {withSymbol(formatAmount(amount), currencySymbol)}
        </div>
        {warningMessage && (
          <Tooltip content={warningMessage}>
            {/* Not a button: it only explains the total, and Tab reaches it so the tooltip opens from the keyboard. */}
            <span
              tabIndex={0}
              role="img"
              aria-label={warningMessage}
              className={classes('rounded-sm text-warning', focusRing)}
            >
              <TriangleAlert className="size-5" aria-hidden />
            </span>
          </Tooltip>
        )}
      </div>
      {yoyPercent !== null ? (
        <div className="mt-auto flex flex-wrap items-center gap-1 pt-1">
          <span className={classes('font-caption inline-flex items-center gap-1 font-medium', yoyTone)}>
            <YoyIcon className="size-3.5 shrink-0" aria-hidden />
            <span className="tabular-nums">{formatPercent(Math.abs(yoyPercent))}</span>
          </span>
          <span className="font-caption text-text-muted">
            {isPartial ? 'run-rate vs' : 'vs'} {previousYear ?? 'prev. year'}
          </span>
        </div>
      ) : (
        footer && <span className="font-caption mt-auto pt-1 text-text-muted">{footer}</span>
      )}
    </div>
  );
}
