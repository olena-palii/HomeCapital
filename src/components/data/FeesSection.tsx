import { Plus } from 'lucide-react';
import { Button, CloseButton } from '../base';
import { formatAmount, formatDate, formatSmallPercent } from '../../format/formatters';

/** What a record was charged, as a line of the section. */
export type FeeLine = {
  /** Unique among the lines; given back by the remove button. */
  key: string;
  /** `YYYY-MM-DD`. */
  date: string;
  /** "Commission", "Tax", or "Hidden fee". */
  kind: string;
  /** The type of the commission or of the tax as its page names it; none for the hidden fee. */
  type: string | null;
  /** In its own currency. */
  amount: number;
  currency: string;
  /** True for a line that is worked out, such as the hidden fee: it has no remove button. */
  fixed?: boolean;
};

/** A kind of fee the section adds. */
export type FeeKindName = 'commissions' | 'taxes';

export type FeesSectionProps = {
  /** The lines in order; `undefined` while they load, when nothing is shown under the heading. */
  lines?: FeeLine[];
  /** The fees against the amount of the record, 0-100; `null` when there is none. */
  percent: number | null;
  /** Asks to remove the line with this key from the record. */
  onRemove: (key: string) => void;
  /** The name of the section: "Fees" by default, or what a page names the refunds of a record. */
  title?: string;
  /** Asks for the chooser of the fees of a kind; left out by a section whose lines are added elsewhere. */
  onAdd?: (kind: FeeKindName) => void;
};

/**
 * The fees of a record in its details panel ([user-interface.md 4.1](../../../docs/design/user-interface.md#fees)):
 * the commissions, the taxes, and the hidden fee it was charged, each in its own currency, with the buttons that add
 * a stored commission or tax and remove one. The refunds of a record are listed the same way, under their own
 * title and without the buttons that add.
 */
export function FeesSection({ lines, percent, onAdd, onRemove, title = 'Fees' }: FeesSectionProps) {
  return (
    <section aria-label={title} className="flex flex-col gap-2 border-t border-border p-5">
      <h3 className="font-overline text-text-muted uppercase">
        {percent === null ? title : `${title} (${formatSmallPercent(percent)})`}
      </h3>
      {lines?.length === 0 && <p className="text-text-faint">{`No ${title.toLowerCase()}`}</p>}
      {lines && lines.length > 0 && (
        <ul className="flex flex-col gap-2">
          {lines.map((line) => {
            const amount = `${formatAmount(line.amount)} ${line.currency}`;
            return (
              <li key={line.key} className="grid grid-cols-[minmax(0,1fr)_auto_auto] items-center gap-x-2">
                <span className="flex min-w-0 flex-col">
                  <span className="flex min-w-0 items-baseline gap-2">
                    <span data-part className="text-text">
                      {line.kind}
                    </span>
                    {line.type && (
                      <span data-part className="font-caption truncate text-text-muted">
                        {line.type}
                      </span>
                    )}
                  </span>
                  <span data-part className="font-numeric font-caption text-text-muted">
                    {formatDate(line.date)}
                  </span>
                </span>
                <span data-part className="font-numeric text-right whitespace-nowrap text-text">
                  {amount}
                </span>
                {/* A line that is not removed keeps the place of the button, so the amounts stay in one column. */}
                {line.fixed ? (
                  <span className="size-7" aria-hidden />
                ) : (
                  <CloseButton
                    size="sm"
                    tooltip
                    label={`Remove ${line.kind} ${amount}`}
                    onClick={() => onRemove(line.key)}
                  />
                )}
              </li>
            );
          })}
        </ul>
      )}
      {onAdd && (
        <div className="flex flex-wrap gap-2 pt-1">
          <Button variant="secondary" icon={Plus} onClick={() => onAdd('commissions')} disabled={lines === undefined}>
            Commission
          </Button>
          <Button variant="secondary" icon={Plus} onClick={() => onAdd('taxes')} disabled={lines === undefined}>
            Tax
          </Button>
        </div>
      )}
    </section>
  );
}
