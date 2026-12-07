import { SquarePen, Trash2 } from 'lucide-react';
import { CutText, RowIconButton, Tooltip } from '../base';
import { formatAmount } from '../../format/formatters';
import { classes, focusRing } from '../../styles/classes';
import type { TransactionStatus } from './TransactionStatusBadge';

/** The record tables that can be created from a transaction. */
export type LinkTable =
  'expenses' | 'incomes' | 'taxes' | 'commissions' | 'dividends' | 'transfers' | 'investments' | 'crypto_investments';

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

/**
 * The Records section of a Transaction's details panel: every record linked to the transaction, each clickable to open
 * its own details with quick Edit and Delete buttons, followed by how much of the transaction's amount is linked and
 * what is left.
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
            const body = (
              <>
                <span className="flex min-w-0 flex-col gap-0.5 text-left">
                  <span className="font-caption text-text-muted">{kind}</span>
                  <CutText className="font-label text-heading">{record.label}</CutText>
                  {record.description && (
                    <span className="font-caption break-words text-text-muted">{record.description}</span>
                  )}
                </span>
                <span className="font-numeric shrink-0 font-semibold whitespace-nowrap text-heading">
                  {formattedAmount}
                </span>
              </>
            );
            return (
              <li
                key={key}
                className="group flex items-center gap-2 rounded-md border border-border bg-surface-muted px-3 py-2 hover:border-border-strong"
              >
                {onOpenRecord ? (
                  <button
                    type="button"
                    onClick={() => onOpenRecord(record)}
                    className={classes(
                      'flex min-w-0 flex-1 cursor-pointer items-center justify-between gap-3 rounded-sm',
                      focusRing,
                    )}
                  >
                    {body}
                  </button>
                ) : (
                  <div className="flex min-w-0 flex-1 items-center justify-between gap-3">{body}</div>
                )}
                {(onEditRecord || onDeleteRecord) && (
                  <div className="flex shrink-0 items-center gap-0.5">
                    {onEditRecord && (
                      <Tooltip content="Edit">
                        <RowIconButton
                          icon={SquarePen}
                          label={`Edit ${kind} ${record.label}`}
                          onClick={() => onEditRecord(record)}
                        />
                      </Tooltip>
                    )}
                    {onDeleteRecord && (
                      <Tooltip content="Delete">
                        <RowIconButton
                          icon={Trash2}
                          label={`Delete ${kind} ${record.label}`}
                          onClick={() => onDeleteRecord(record)}
                        />
                      </Tooltip>
                    )}
                  </div>
                )}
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
