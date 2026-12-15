import type { LinkTable, TransferDirection } from '@services';
import { RecordTransactionSection, usePanelLoad } from '../../components/data';
import { usePageLinks } from '../data/relations';
import { reconciliationTarget } from './links';

export type RecordTransactionProps = {
  table: LinkTable;
  /** The record; the transfer for a side. */
  id: number;
  /** The side of a transfer. */
  direction?: TransferDirection;
  /** Anything that is new when the record may have changed, such as the answer of the list. */
  version?: unknown;
};

/**
 * The section Transaction of the details of a record made of a transaction: Bank Description, Counterparty, and
 * Operation Amount, with Open transaction, which shows it on Reconciliation. Nothing for a record without one.
 */
export function RecordTransaction({ table, id, direction, version }: RecordTransactionProps) {
  const links = usePageLinks();
  // What was loaded for the record shown stays while the panel moves to another one, as every section of it.
  const { data } = usePanelLoad(
    `${table}-${id}-${direction ?? ''}`,
    () => window.api.transactionLinks.of(table, id, direction),
    [version],
  );
  if (!data) return null;
  return (
    <RecordTransactionSection
      transaction={data}
      title={
        direction === 'outgoing' ? 'Sent Transaction' : direction === 'incoming' ? 'Received Transaction' : undefined
      }
      onOpen={(transactionId) => links.open(reconciliationTarget(transactionId, data.status))}
    />
  );
}
