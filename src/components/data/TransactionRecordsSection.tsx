import { ArrowUpRight, Split, SquarePen, Trash2 } from 'lucide-react';
import { CutText, RowIconButton, Tooltip } from '../base';
import { formatAmount } from '../../format/formatters';
import { classes, focusRing } from '../../styles/classes';
import type { TransactionStatus } from './TransactionStatusBadge';

/** The record tables that can be created from a transaction. */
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

/** One record linked to a transaction, as shown in its Records section. */
export type LinkedRecordItem = {
  table: LinkTable;
  id: number;
  /** For a transfer side: outgoing or incoming. */
  direction?: 'outgoing' | 'incoming';
  /** Amount as the record's own table stores it. */
  original_amount: number;
  /** Signed amount the record contributes to the transaction. */
  adds: number;
  description: string | null;
  /** Category, type, stock, code of a crypto currency, or the other account of a transfer. */
  label: string;
  /** Whether a part may be split off it: an expense, an income, or a tax that is not a linked refund. */
  splittable?: boolean;
};

export type TransactionRecordsSectionProps = {
  status: TransactionStatus;
  /** Transaction amount, signed (negative for money out, positive for money in). */
  amount: number;
  currency: string;
  /** Sum of `adds` of the linked records, signed. */
  linked: number;
  /** `amount - linked`, signed. */
  remainder: number;
  /** Linked records; `undefined` while loading. */
  records?: LinkedRecordItem[];
  /** Section heading; defaults to "Linked Records". */
  title?: string;
  /** Opens the details of the clicked record on its own page. */
  onOpenRecord?: (record: LinkedRecordItem) => void;
  /** Opens the Edit dialog of the record right from the transaction details. */
  onEditRecord?: (record: LinkedRecordItem) => void;
  /** Opens the Split dialog of a record that may be split, right from the transaction details. */
  onSplitRecord?: (record: LinkedRecordItem) => void;
  /** Asks to delete the record right from the transaction details. */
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

function recordKindLabel(record: LinkedRecordItem): string {
  const base = tableLabels[record.table];
  if (record.table === 'transfers' && record.direction) {
    return `${base} (${record.direction})`;
  }
  return base;
}

/**
 * Formats "Linked X of Y CCY" using unsigned magnitudes when the transaction and linked total have the same sign
 * (e.g. `-100.00` of `-105.00 EUR` -> `Linked 100.00 of 105.00 EUR`), and signed values otherwise.
 */
function linkedSummary(amount: number, linked: number, currency: string): string {
  const sameDirection = (amount <= 0 && linked <= 0) || (amount >= 0 && linked >= 0);
  const shownLinked = sameDirection ? Math.abs(linked) : linked;
  const shownAmount = sameDirection ? Math.abs(amount) : amount;
  return `Linked ${formatAmount(shownLinked)} of ${formatAmount(shownAmount)} ${currency}`;
}

export type LinkedItemCardProps = {
  /** Small caption above the label (e.g. "Expense", "Account", "Transaction"). */
  kind: string;
  /** Primary title of the linked item. */
  label: string;
  /** Optional secondary detail line. */
  description?: string | null;
  /** Optional formatted amount shown on the right. */
  amount?: string;
  /** Card background: `muted` (default, on elevated panel) or `surface` (nested inside a muted section). */
  surface?: 'muted' | 'surface';
  /** Opens the linked item via an ArrowUpRight icon button on the right. */
  onOpen?: () => void;
  /** Opens the Edit dialog via a SquarePen icon button on the right. */
  onEdit?: () => void;
  /** Opens the Split dialog via a Split icon button between Edit and Delete. */
  onSplit?: () => void;
  /** Asks to delete via a Trash2 icon button on the right. */
  onDelete?: () => void;
};

/**
 * A compact card for a linked record, transaction, or account: shows its kind, label, optional description and
 * amount, and right-side icon actions (Open with ArrowUpRight, plus optional Edit, Split, and Delete).
 */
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

/**
 * The Records section of a Transaction's details panel: every record linked to the transaction, each with an Open
 * link button (and optional Edit, Split, and Delete buttons), followed by how much of the transaction's amount is
 * linked and what is left.
 */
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
  const hasRemainder = Math.abs(remainder) >= 0.005;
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
