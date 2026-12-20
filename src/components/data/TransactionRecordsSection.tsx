import { ArrowUpRight, Split, SquarePen, Trash2 } from 'lucide-react';
import { CutText, RowIconButton, Tooltip } from '../base';
import { formatAmount } from '../../format/formatters';
import { classes, focusRing } from '../../styles/classes';
import type { TransactionStatus } from './TransactionStatusBadge';

export type LinkTable =
  | 'expenses'
  | 'incomes'
  | 'taxes'
  | 'commissions'
  | 'dividends'
  | 'transfers'
  | 'investments'
  | 'crypto_investments'
  | 'debt_records';

export type LinkedRecordItem = {
  table: LinkTable;
  id: number;
  direction?: 'outgoing' | 'incoming';
  original_amount: number;
  adds: number;
  description: string | null;
  label: string;
  splittable?: boolean;
};

export type TransactionRecordsSectionProps = {
  status: TransactionStatus;
  amount: number;
  currency: string;
  linked: number;
  remainder: number;
  records?: LinkedRecordItem[];
  title?: string;
  onOpenRecord?: (record: LinkedRecordItem) => void;
  onEditRecord?: (record: LinkedRecordItem) => void;
  onSplitRecord?: (record: LinkedRecordItem) => void;
  onDeleteRecord?: (record: LinkedRecordItem) => void;
};

const tableLabels: Record<LinkTable, string> = {
  expenses: 'Expense',
  incomes: 'Income',
  taxes: 'Tax',
  commissions: 'Commission',
  dividends: 'Dividend',
  transfers: 'Transfer',
  investments: 'Investment',
  crypto_investments: 'Crypto Investment',
  debt_records: 'Debt',
};

const roundsToACent = 0.005;

function recordKindLabel(record: LinkedRecordItem): string {
  const base = tableLabels[record.table];
  if (record.table === 'transfers' && record.direction) {
    return `${base} (${record.direction})`;
  }
  return base;
}

function linkedSummary(amount: number, linked: number, currency: string): string {
  const sameDirection = (amount <= 0 && linked <= 0) || (amount >= 0 && linked >= 0);
  const shownLinked = sameDirection ? Math.abs(linked) : linked;
  const shownAmount = sameDirection ? Math.abs(amount) : amount;
  return `Linked ${formatAmount(shownLinked)} of ${formatAmount(shownAmount)} ${currency}`;
}

export type LinkedItemCardProps = {
  kind: string;
  label: string;
  description?: string | null;
  amount?: string;
  surface?: 'muted' | 'surface';
  onOpen?: () => void;
  onEdit?: () => void;
  onSplit?: () => void;
  onDelete?: () => void;
};

export function LinkedItemCard({
  kind,
  label,
  description,
  amount,
  surface = 'muted',
  onOpen,
  onEdit,
  onSplit,
  onDelete,
}: LinkedItemCardProps) {
  return (
    <div
      className={classes(
        'group flex items-center gap-2 rounded-md border border-border px-3 py-2 hover:border-border-strong',
        surface === 'surface' ? 'bg-surface' : 'bg-surface-muted',
      )}
    >
      <div className="flex min-w-0 flex-1 flex-col gap-0.5 text-left">
        {onOpen ? (
          <button
            type="button"
            aria-label={`Open ${kind} ${label}`}
            onClick={onOpen}
            className={classes(
              'font-caption inline-flex w-fit cursor-pointer items-center gap-0.5 rounded-xs text-text-muted hover:text-heading',
              focusRing,
            )}
          >
            <span>{kind}</span>
            <ArrowUpRight className="size-4 shrink-0" aria-hidden />
          </button>
        ) : (
          <span className="font-caption text-text-muted">{kind}</span>
        )}
        <div className="flex min-w-0 items-baseline justify-between gap-3">
          <CutText className="font-label text-heading">{label}</CutText>
          {amount && (
            <span className="font-numeric shrink-0 font-semibold whitespace-nowrap text-heading">{amount}</span>
          )}
        </div>
        {description && <span className="font-caption line-clamp-2 break-words text-text-muted">{description}</span>}
      </div>
      {(onEdit || onSplit || onDelete) && (
        <div className="flex shrink-0 items-center gap-0.5">
          {onEdit && (
            <Tooltip content="Edit">
              <RowIconButton icon={SquarePen} label={`Edit ${kind} ${label}`} onClick={onEdit} />
            </Tooltip>
          )}
          {onSplit && (
            <Tooltip content="Split">
              <RowIconButton icon={Split} label={`Split ${kind} ${label}`} onClick={onSplit} />
            </Tooltip>
          )}
          {onDelete && (
            <Tooltip content="Delete">
              <RowIconButton icon={Trash2} label={`Delete ${kind} ${label}`} onClick={onDelete} />
            </Tooltip>
          )}
        </div>
      )}
    </div>
  );
}

export function TransactionRecordsSection({
  status,
  amount,
  currency,
  linked,
  remainder,
  records,
  title = 'Linked Records',
  onOpenRecord,
  onEditRecord,
  onSplitRecord,
  onDeleteRecord,
}: TransactionRecordsSectionProps) {
  const hasRemainder = Math.abs(remainder) >= roundsToACent;
  return (
    <section aria-label={title} className="flex flex-col gap-3 border-t border-border p-5">
      <h3 className="font-overline text-text-muted uppercase">{title}</h3>
      {records?.length === 0 && (
        <p className="text-text-faint">{status === 'ignored' ? 'Transaction is ignored' : 'No records'}</p>
      )}
      {records && records.length > 0 && (
        <ul className="flex flex-col gap-2">
          {records.map((record) => {
            const key = `${record.table}-${record.id}-${record.direction ?? ''}`;
            const kind = recordKindLabel(record);
            const formattedAmount = `${formatAmount(record.original_amount)} ${currency}`;
            return (
              <li key={key}>
                <LinkedItemCard
                  kind={kind}
                  label={record.label}
                  description={record.description}
                  amount={formattedAmount}
                  onOpen={onOpenRecord ? () => onOpenRecord(record) : undefined}
                  onEdit={onEditRecord ? () => onEditRecord(record) : undefined}
                  onSplit={onSplitRecord && record.splittable ? () => onSplitRecord(record) : undefined}
                  onDelete={onDeleteRecord ? () => onDeleteRecord(record) : undefined}
                />
              </li>
            );
          })}
        </ul>
      )}
      {status !== 'ignored' && records !== undefined && (
        <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1 pt-0.5">
          <span className="font-caption font-numeric text-text-secondary">
            {linkedSummary(amount, linked, currency)}
          </span>
          {status === 'pending' && hasRemainder && (
            <span className="font-caption font-numeric text-warning-text">
              {`${formatAmount(remainder)} ${currency} left`}
            </span>
          )}
        </div>
      )}
    </section>
  );
}
