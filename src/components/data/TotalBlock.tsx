import { TriangleAlert } from 'lucide-react';
import { agree, countOf, formatAmount } from '../../format/formatters';
import { classes, focusRing } from '../../styles/classes';
import { Tooltip } from '../base';

export type TotalBlockProps = {
  /** The label from the page card, such as "Total expenses". */
  label: string;
  /** Sum of all matching records in `currency`, not rounded (`ListSummary.totalAmount`). */
  amount: number;
  /** The code of the currency selected in the header, for the warning: "EUR". */
  currency: string;
  /** Its symbol, after the amount: "€". */
  symbol: string;
  /** Number of what the total counts: matching records (`ListResult.total`), or `ListSummary.count`. */
  count: number;
  /** How many of them could not be converted (`ListSummary.unconverted`). */
  unconverted: number;
  /** What the total counts when it is not matching records, singular: "balance". */
  noun?: string;
};

/** Total of the matching records of a data page ([user-interface.md Total](../../../docs/design/user-interface.md#total)). */
export function TotalBlock({ label, amount, currency, symbol, count, unconverted, noun }: TotalBlockProps) {
  const message = `${countOf(unconverted, noun ?? 'record')} could not be converted to ${currency} and ${agree('is', unconverted)} not included in the total.`;
  return (
    // A card like the filter panel, so the total reads as one summary of the page. 272px fits "100,000,000.00 CHF"
    // with the warning, so the card keeps its width whatever the total.
    <div className="flex min-w-68 flex-col gap-1 self-start rounded-lg border border-border bg-surface-muted px-4 py-3">
      <span className="font-caption text-text-muted">{label}</span>
      <span className="flex items-center gap-2">
        <span className="font-title text-heading">{`${formatAmount(amount)} ${symbol}`}</span>
        {unconverted > 0 && (
          <Tooltip content={message}>
            {/* Not a button: it only explains the total, and Tab reaches it so the tooltip opens from the keyboard. */}
            <span
              tabIndex={0}
              role="img"
              aria-label={message}
              className={classes('rounded-sm text-warning', focusRing)}
            >
              <TriangleAlert className="size-5" aria-hidden />
            </span>
          </Tooltip>
        )}
      </span>
      <span className="font-caption text-text-muted">{countOf(count, noun ?? 'matching record')}</span>
    </div>
  );
}
