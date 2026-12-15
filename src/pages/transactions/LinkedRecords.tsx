import type { LinkedRecord, TransactionRecords } from '@services';
import { TransactionRecordsSection, usePanelLoad } from '../../components/data';
import type { LinkedRecordItem } from '../../components/data';
import { usePageLinks } from '../data/relations';
import { recordTarget } from './links';

/**
 * The records of a transaction, with its status and what is left of its amount, loaded for the details panel.
 * @param id - the transaction; none loads nothing.
 * @param version - anything that is new when the records may have changed, such as the answer of the list.
 * @returns what was loaded; what was loaded for the transaction before stays until that of this one loads.
 */
function useTransactionRecords(id: number | undefined, version: unknown): TransactionRecords | undefined {
  const { data } = usePanelLoad(id, async () => {
    if (id === undefined) return undefined;
    const result = await window.api.transactionLinks.records(id);
    return result.ok ? result.data : undefined;
  }, [version]);
  return data;
}

/** The record of the transaction that the section gives back: one of those it was given. */
const recordOf = (records: TransactionRecords, item: LinkedRecordItem) =>
  records.records.find((record) => record === item) as LinkedRecord;

export type LinkedRecordsProps = {
  /** The transaction. */
  id: number;
  /** Anything that is new when the records may have changed, such as the answer of the list. */
  version?: unknown;
  /** Opens Edit of a record; none on a page where records are only read. */
  onEdit?: (record: LinkedRecord, records: TransactionRecords) => void;
  /** Opens Split of a record that may be split; none on a page where records are only read. */
  onSplit?: (record: LinkedRecord, records: TransactionRecords) => void;
  /** Asks to delete a record; none on a page where records are only read. */
  onDelete?: (record: LinkedRecord, records: TransactionRecords) => void;
};

/**
 * The section Linked Records of the details of a transaction (user-interface.md 4.1, Linked Records): each record
 * opens on its own page, with Edit, Split, and Delete where the page gives them.
 */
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
