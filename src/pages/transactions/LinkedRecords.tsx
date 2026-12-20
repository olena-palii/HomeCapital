import type { LinkedRecord, TransactionRecords } from '@services';
import { TransactionRecordsSection, usePanelLoad } from '../../components/data';
import type { LinkedRecordItem } from '../../components/data';
import { usePageLinks } from '../data/relations';
import { recordTarget } from './links';

function useTransactionRecords(id: number | undefined, version: unknown): TransactionRecords | undefined {
  const { data } = usePanelLoad(id, async () => {
    if (id === undefined) return undefined;
    const result = await window.api.transactionLinks.records(id);
    return result.ok ? result.data : undefined;
  }, [version]);
  return data;
}

const recordOf = (records: TransactionRecords, item: LinkedRecordItem) =>
  records.records.find((record) => record === item) as LinkedRecord;

export type LinkedRecordsProps = {
  id: number;
  version?: unknown;
  onEdit?: (record: LinkedRecord, records: TransactionRecords) => void;
  onSplit?: (record: LinkedRecord, records: TransactionRecords) => void;
  onDelete?: (record: LinkedRecord, records: TransactionRecords) => void;
};

export function LinkedRecords({ id, version, onEdit, onSplit, onDelete }: LinkedRecordsProps) {
  const links = usePageLinks();
  const records = useTransactionRecords(id, version);
  return (
    <TransactionRecordsSection
      status={records?.status ?? 'pending'}
      amount={records?.amount ?? 0}
      currency={records?.currency ?? ''}
      linked={records?.linked ?? 0}
      remainder={records?.remainder ?? 0}
      records={records?.records}
      onOpenRecord={(record) => links.open(recordTarget(record.table, record.id, id))}
      onEditRecord={onEdit && records && ((item) => onEdit(recordOf(records, item), records))}
      onSplitRecord={onSplit && records && ((item) => onSplit(recordOf(records, item), records))}
      onDeleteRecord={onDelete && records && ((item) => onDelete(recordOf(records, item), records))}
    />
  );
}
