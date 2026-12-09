import { Check, Plus, Trash2 } from 'lucide-react';
import type { WrittenBalanceLine } from '@services';
import { Button, RowIconButton } from '../../components/base';
import { formatAmount, formatDate, formatDifference } from '../../format/formatters';

export type WrittenBalancesSectionProps = {
  /** The currency of the row. */
  currency: string;
  /** Newest first. */
  lines: WrittenBalanceLine[];
  onAdd: () => void;
  onDelete: (line: WrittenBalanceLine) => void;
};

/**
 * Written Balances of the details of a Balance Check row (user-interface.md 5.7): a card per written balance with
 * what the account held on its date. A written balance is not edited: it is deleted and added again.
 */
export function WrittenBalancesSection({ currency, lines, onAdd, onDelete }: WrittenBalancesSectionProps) {
  const money = (amount: number) => `${formatAmount(amount)} ${currency}`;
  return (
    <section aria-label="Written Balances" className="flex flex-col gap-3 border-t border-border p-5">
      <div className="flex items-center justify-between gap-2">
        <h3 className="font-overline text-text-muted uppercase">Written Balances</h3>
        <Button variant="secondary" icon={Plus} onClick={onAdd}>
          Add
        </Button>
      </div>
      {lines.length === 0 ? (
        <p className="text-text-faint">No written balances</p>
      ) : (
        <ul className="flex flex-col gap-2">
          {lines.map((line) => (
            <li
              key={line.id}
              className="flex flex-col gap-0.5 rounded-md border border-border bg-surface-muted px-3 py-2"
            >
              {line.description && <p className="font-caption text-text-muted">{line.description}</p>}
              <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-2">
                <div className="flex items-baseline justify-between gap-2">
                  <span className="font-numeric font-medium text-text">{formatDate(line.date)}</span>
                  <span className="font-numeric font-medium text-text">{money(line.amount)}</span>
                </div>
                <RowIconButton
                  icon={Trash2}
                  label={`Delete written balance of ${money(line.amount)} on ${formatDate(line.date)}`}
                  onClick={() => onDelete(line)}
                />
              </div>
              <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-2">
                <div className="flex items-baseline justify-between gap-2 text-text-muted">
                  <span>On that day</span>
                  <span className="font-numeric">{money(line.on_that_day)}</span>
                </div>
                <span className="flex h-5 w-7 items-center justify-center">
                  {line.difference === 0 && (
                    <Check role="img" aria-label="No difference" className="size-4 text-success" />
                  )}
                </span>
              </div>
              {line.difference !== null && line.difference !== 0 && (
                <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-2">
                  <div className="flex items-baseline justify-between gap-2 text-danger-text">
                    <span>Difference</span>
                    <span className="font-numeric">
                      {formatDifference(line.difference)} {currency}
                    </span>
                  </div>
                  <span className="w-7" aria-hidden />
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
