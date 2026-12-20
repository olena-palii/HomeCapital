import { ArrowDown, ArrowUp, Minus, TriangleAlert } from 'lucide-react';
import { agree, countOf, formatAmount, formatPercent, withSymbol } from '../../format/formatters';
import { classes, focusRing } from '../../styles/classes';
import { Tooltip } from './Tooltip';

export type TotalCardProps = {
  title: string;
  amount: number;
  currencySymbol: string;
  count: number;
  noun?: string;
  currency?: string;
  unconverted?: number;
  yoyPercent?: number | null;
  favorable?: 'up' | 'down';
  previousYear?: number;
  isPartial?: boolean;
  footer?: string;
  className?: string;
};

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
