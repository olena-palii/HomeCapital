import type { LinkTable, TransferDirection } from '@services';
import { RecordTransactionSection, usePanelLoad } from '../../components/data';
import { usePageLinks } from '../data/relations';
import { reconciliationTarget } from './links';

export type RecordTransactionProps = {
  table: LinkTable;
  id: number;
  direction?: TransferDirection;
  version?: unknown;
};

export function RecordTransaction({ table, id, direction, version }: RecordTransactionProps) {
  const links = usePageLinks();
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
