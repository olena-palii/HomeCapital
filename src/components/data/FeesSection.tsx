import { Plus } from 'lucide-react';
import { Button, CloseButton } from '../base';
import { formatAmount, formatDate, formatSmallPercent } from '../../format/formatters';

export type FeeLine = {
  key: string;
  date: string;
  kind: string;
  type: string | null;
  amount: number;
  currency: string;
  fixed?: boolean;
};

export type FeeKindName = 'commissions' | 'taxes';

export type FeesSectionProps = {
  lines?: FeeLine[];
  percent: number | null;
  onRemove: (key: string) => void;
  title?: string;
  onAdd?: (kind: FeeKindName) => void;
};

const RemoveButtonPlace = () => <span className="size-7" aria-hidden />;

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
                {line.fixed ? (
                  <RemoveButtonPlace />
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
