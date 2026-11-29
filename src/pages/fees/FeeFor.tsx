import { useEffect, useState } from 'react';
import type { FeeRecord, FeeRecordTable } from '@services';
import { ForSection, RecordChooser } from '../../components/data';
import { feeKinds, feeTypeLabel, recordTables } from './feeTypes';
import type { FeeKind } from './feeTypes';
import { UnlinkDialog } from './UnlinkDialog';

/** The messages of a failed answer, or of a thrown error, as one text. */
const messageOf = (reason: unknown) => (reason instanceof Error ? reason.message : String(reason));
const issuesOf = (issues: { message: string }[]) => issues.map((issue) => issue.message).join('; ');

/** A table of records in the singular: "Transfer". */
const nounOf = (table: FeeRecordTable) => recordTables.find((other) => other.value === table)?.noun ?? table;

/** A listed commission or tax, as far as its record and its card go. */
export type FeeRow = {
  id: number;
  date: string;
  original_amount: number;
  original_currency: string;
  type: string;
  /** Whether the fee was taken before the money reached any account. */
  external?: boolean;
  description: string | null;
  /** The record the fee is linked to; `null` for none. */
  record: FeeRecord | null;
  /** The fee a refund gives back: a linked refund is charged on the record of that fee, and is not linked here. */
  refund_of_id?: number | null;
};

/**
 * The table the chooser of records opens on: a tax is taken from an income; a commission of a broker is paid for an
 * investment, and any other commission for a transfer.
 */
function defaultTable(kind: FeeKind, type: string): FeeRecordTable {
  if (kind === 'taxes') return 'incomes';
  return type === 'broker' ? 'investments' : 'transfers';
}

export type FeeForProps = {
  /** Commissions or taxes. */
  kind: FeeKind;
  /** The fee, as its listed row has it. */
  fee: FeeRow;
  /** Called after a record was linked or unlinked: the rows load again. */
  onWritten: () => void;
};

/**
 * The record of a commission or a tax in its details panel (user-interface.md 4.1, Fees): the section Tax For or
 * Commission For, the
 * chooser of records its Link opens, and the confirmation of unlinking. Linking and unlinking write at once.
 */
export function FeeFor({ kind, fee, onWritten }: FeeForProps) {
  const { id, record } = fee;
  const [linking, setLinking] = useState(false);
  const [removing, setRemoving] = useState(false);
  const { noun } = feeKinds[kind];
  /** Unlinks the fee; resolves to why it failed, or to `null` when done. */
  const unlink = async (): Promise<string | null> => {
    try {
      const result = await window.api.fees.unlink(kind, [id]);
      if (!result.ok) return issuesOf(result.issues);
    } catch (reason) {
      return messageOf(reason);
    }
    setRemoving(false);
    onWritten();
    return null;
  };
  return (
    <>
      <ForSection
        title={`${feeKinds[kind].title} For`}
        // A linked refund follows its original: its record is not changed here.
        fixed={fee.refund_of_id != null}
        record={record && { ...record, caption: nounOf(record.table) }}
        onLink={() => setLinking(true)}
        onRemove={() => setRemoving(true)}
      />
      {linking && (
        <FeeRecordChooser
          kind={kind}
          fee={fee}
          onClose={(linked) => {
            setLinking(false);
            if (linked) onWritten();
          }}
        />
      )}
      {removing && record && (
        <UnlinkDialog title="Unlink Transaction" action="Unlink" onUnlink={unlink} onClose={() => setRemoving(false)}>
          <p>
            Unlink this {noun} from{' '}
            <strong>
              {nounOf(record.table)} {record.label}
            </strong>
            ? Both stay, and the {noun} is linked to nothing.
          </p>
        </UnlinkDialog>
      )}
    </>
  );
}

type FeeRecordChooserProps = {
  kind: FeeKind;
  fee: FeeRow;
  /** Called when the chooser closes; `linked` after a record was linked. */
  onClose: (linked: boolean) => void;
};

/** The chooser of the record of a fee: loads the records of the open table that the fee may be of, and links one. */
function FeeRecordChooser({ kind, fee, onClose }: FeeRecordChooserProps) {
  const feeId = fee.id;
  const [table, setTable] = useState<FeeRecordTable>(() => defaultTable(kind, fee.type));
  const [search, setSearch] = useState('');
  const [found, setFound] = useState<{ table: FeeRecordTable; records: FeeRecord[] }>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    let current = true;
    void Promise.resolve()
      .then(() => window.api.fees.records(kind, feeId, table, search))
      .then((result) => current && setFound({ table, records: result.ok ? result.data : [] }))
      .catch(() => current && setFound({ table, records: [] }));
    return () => {
      current = false;
    };
  }, [kind, feeId, table, search]);
  // The records of the table left stay while those of the chosen one load, so the dialog keeps its height; they
  // are not linked meanwhile.
  const records = found?.records;
  const loading = found !== undefined && found.table !== table;
  const link = async (recordId: number) => {
    setBusy(true);
    setError(null);
    try {
      const result = await window.api.fees.link(kind, [feeId], table, recordId);
      if (result.ok) return onClose(true);
      setError(issuesOf(result.issues));
    } catch (reason) {
      setError(messageOf(reason));
    }
    setBusy(false);
  };
  return (
    <RecordChooser
      title="Link Transaction"
      error={error}
      fee={{
        id: fee.id,
        date: fee.date,
        amount: fee.original_amount,
        currency: fee.original_currency,
        type: feeTypeLabel(kind, fee.type, fee.external),
        description: fee.description,
        caption: `This ${feeKinds[kind].noun}`,
      }}
      tables={recordTables}
      table={table}
      onTable={setTable}
      choices={records}
      loading={loading}
      onSearch={setSearch}
      onChoose={(choice) => void link(choice.id)}
      busy={busy}
      onClose={() => onClose(false)}
    />
  );
}
