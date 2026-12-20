import { useEffect, useState } from 'react';
import type { FeeRecord, FeeRecordTable } from '@services';
import { ForSection, RecordChooser } from '../../components/data';
import { feeKinds, feeTypeLabel, recordTables } from './feeTypes';
import type { FeeKind } from './feeTypes';
import { UnlinkDialog } from './UnlinkDialog';

const errorText = (reason: unknown) => (reason instanceof Error ? reason.message : String(reason));
const issuesOf = (issues: { message: string }[]) => issues.map((issue) => issue.message).join('; ');

const singularNounOf = (table: FeeRecordTable) => recordTables.find((other) => other.value === table)?.noun ?? table;

export type FeeRow = {
  id: number;
  date: string;
  original_amount: number;
  original_currency: string;
  type: string;
  external?: boolean;
  description: string | null;
  record: FeeRecord | null;
  refund_of_id?: number | null;
};

function defaultTable(kind: FeeKind, type: string): FeeRecordTable {
  if (kind === 'taxes') return 'incomes';
  return type === 'broker' ? 'investments' : 'transfers';
}

export type FeeForProps = {
  kind: FeeKind;
  fee: FeeRow;
  onWritten: () => void;
};

export function FeeFor({ kind, fee, onWritten }: FeeForProps) {
  const { id, record } = fee;
  const [linking, setLinking] = useState(false);
  const [removing, setRemoving] = useState(false);
  const { noun } = feeKinds[kind];
  const linkedRefundFollowsItsOriginal = fee.refund_of_id != null;
  const unlink = async (): Promise<string | null> => {
    try {
      const result = await window.api.fees.unlink(kind, [id]);
      if (!result.ok) return issuesOf(result.issues);
    } catch (reason) {
      return errorText(reason);
    }
    setRemoving(false);
    onWritten();
    return null;
  };
  return (
    <>
      <ForSection
        title={`${feeKinds[kind].title} For`}
        fixed={linkedRefundFollowsItsOriginal}
        record={record && { ...record, caption: singularNounOf(record.table) }}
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
              {singularNounOf(record.table)} {record.label}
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
  onClose: (linked: boolean) => void;
};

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
  const recordsKeptWhileNextTableLoads = found?.records;
  const nextTableLoading = found !== undefined && found.table !== table;
  const link = async (recordId: number) => {
    setBusy(true);
    setError(null);
    try {
      const result = await window.api.fees.link(kind, [feeId], table, recordId);
      if (result.ok) return onClose(true);
      setError(issuesOf(result.issues));
    } catch (reason) {
      setError(errorText(reason));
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
      choices={recordsKeptWhileNextTableLoads}
      loading={nextTableLoading}
      onSearch={setSearch}
      onChoose={(choice) => void link(choice.id)}
      busy={busy}
      onClose={() => onClose(false)}
    />
  );
}
