import { ArrowUpRight } from 'lucide-react';
import { TextButton } from '../base';
import { formatAmount } from '../../format/formatters';

/** The statement transaction a record came from, as shown in the record's details panel. */
export type LinkedTransactionInfo = {
  id: number;
  bank_description: string | null;
  bank_counterparty: string | null;
  bank_original_amount: number | null;
  bank_original_currency: string | null;
};

export type RecordTransactionSectionProps = {
  /** The linked transaction; `undefined` while loading, `null` when the record is not linked. */
  transaction?: LinkedTransactionInfo | null;
  /** Opens the transaction's details or page. */
  onOpen: (transactionId: number) => void;
  /** Heading of the section; defaults to "Transaction". A side of a transfer names its own. */
  title?: string;
};

/**
 * The Transaction section of a linked record's details panel: Bank Description, Counterparty, and Operation Amount
 * (when present), with a link that opens the transaction.
 */
export function RecordTransactionSection({
  transaction,
  onOpen,
  title = 'Transaction',
}: RecordTransactionSectionProps) {
  if (transaction === null) return null;
  const operationAmount =
    transaction && transaction.bank_original_amount !== null && transaction.bank_original_currency !== null
      ? `${formatAmount(transaction.bank_original_amount)} ${transaction.bank_original_currency}`
      : null;
  return (
    <section aria-label={title} className="flex flex-col gap-3 border-t border-border p-5">
      <div className="flex items-center justify-between gap-2">
        <h3 className="font-overline text-text-muted uppercase">{title}</h3>
        {transaction && (
          <TextButton onClick={() => onOpen(transaction.id)} className="inline-flex items-center gap-1">
            Open transaction
            <ArrowUpRight className="size-3.5" aria-hidden />
          </TextButton>
        )}
      </div>
      {transaction && (
        <dl className="grid grid-cols-[auto_minmax(0,1fr)] items-baseline gap-x-4 gap-y-2">
          {transaction.bank_description && (
            <div className="contents">
              <dt className="text-text-muted">Bank Description</dt>
              <dd className="min-w-0 break-words text-right text-text">{transaction.bank_description}</dd>
            </div>
          )}
          {transaction.bank_counterparty && (
            <div className="contents">
              <dt className="text-text-muted">Counterparty</dt>
              <dd className="min-w-0 break-words text-right text-text">{transaction.bank_counterparty}</dd>
            </div>
          )}
          {operationAmount && (
            <div className="contents">
              <dt className="text-text-muted">Operation Amount</dt>
              <dd className="font-numeric text-right whitespace-nowrap text-text">{operationAmount}</dd>
            </div>
          )}
          {!transaction.bank_description && !transaction.bank_counterparty && !operationAmount && (
            <p className="col-span-2 text-text-faint">Linked to transaction #{transaction.id}</p>
          )}
        </dl>
      )}
    </section>
  );
}
