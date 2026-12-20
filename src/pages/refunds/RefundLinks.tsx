import { useEffect, useState } from 'react';
import type { RecordRefunds, RefundCandidate, RefundTable } from '@services';
import { FeesSection, ForSection, RecordChooser, usePanelLoad } from '../../components/data';
import type { FeeLine, RecordChoice } from '../../components/data';
import { formatAmount } from '../../format/formatters';
import { feeTypeLabel } from '../fees/feeTypes';
import { UnlinkDialog } from '../fees/UnlinkDialog';

const errorText = (reason: unknown) => (reason instanceof Error ? reason.message : String(reason));
const issuesOf = (issues: { message: string }[]) => issues.map((issue) => issue.message).join('; ');

export type RefundNames = {
  name: string;
  plural: string;
  noun: string;
};

export type RefundRow = {
  id: number;
  date: string;
  original_amount: number;
  original_currency: string;
  description: string | null;
  refund_of_id: number | null;
};

type Linked = {
  id: number;
  label: string;
  external?: boolean;
  date: string;
  original_amount: number;
  original_currency: string;
  description: string | null;
};

const pageLabelOf = (table: RefundTable, { label, external }: Pick<Linked, 'label' | 'external'>) =>
  table === 'commissions' || table === 'taxes' ? (feeTypeLabel(table, label, external) ?? label) : label;

const cardOf = (table: RefundTable, record: Linked) => ({
  id: record.id,
  label: pageLabelOf(table, record),
  parts: [{ date: record.date, amount: record.original_amount, currency: record.original_currency }],
  description: record.description,
});

const unsignedAsAFeeLine = (amount: number) => Math.abs(amount);

const titleCase = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

export type RefundLinksProps = {
  table: RefundTable;
  row: RefundRow;
  names: RefundNames;
  version?: unknown;
  onWritten: () => void;
};

export function RefundLinks({ table, row, names, version, onWritten }: RefundLinksProps) {
  const { id } = row;
  const { name, plural, noun } = names;
  const [linking, setLinking] = useState(false);
  const [removing, setRemoving] = useState<{ refundId: number; text: string; from: string } | null>(null);
  const { data: shown, loaded: loadedForThisRecord } = usePanelLoad(id, async (): Promise<RecordRefunds> => {
    const none = { original: null, items: [], percent: null };
    try {
      const result = await window.api.refunds.of(table, id);
      return result.ok ? result.data : none;
    } catch {
      return none;
    }
  }, [table, version]);
  const isRefund = row.original_amount < 0;

  const unlink = async (refundId: number): Promise<string | null> => {
    try {
      const result = await window.api.refunds.unlink(table, [refundId]);
      if (!result.ok) return issuesOf(result.issues);
    } catch (reason) {
      return errorText(reason);
    }
    setRemoving(null);
    onWritten();
    return null;
  };
  const amountOf = (record: { original_amount: number; original_currency: string }) =>
    `${formatAmount(record.original_amount)} ${record.original_currency}`;
  const lines: FeeLine[] = (shown?.items ?? []).map((item) => ({
    key: String(item.id),
    date: item.date,
    kind: name,
    type: null,
    amount: unsignedAsAFeeLine(item.original_amount),
    currency: item.original_currency,
  }));

  return (
    <>
      {isRefund && shown && (
        <ForSection
          title={`${name} For`}
          record={shown.original && cardOf(table, shown.original)}
          onLink={() => setLinking(true)}
          onRemove={() =>
            loadedForThisRecord &&
            shown.original &&
            setRemoving({
              refundId: id,
              text: `Unlink this ${name.toLowerCase()} from`,
              from: `${titleCase(noun)} ${pageLabelOf(table, shown.original)} ${amountOf(shown.original)}`,
            })
          }
        />
      )}
      {lines.length > 0 && (
        <FeesSection
          title={plural}
          lines={lines}
          percent={shown?.percent ?? null}
          onRemove={(key) => {
            const item = shown?.items.find((other) => String(other.id) === key);
            if (loadedForThisRecord && item)
              setRemoving({
                refundId: item.id,
                text: `Unlink this ${noun} from`,
                from: `${name} ${amountOf({ ...item, original_amount: Math.abs(item.original_amount) })}`,
              });
          }}
        />
      )}
      {linking && (
        <OriginalChooser
          table={table}
          row={row}
          names={names}
          onClose={(linked) => {
            setLinking(false);
            if (linked) onWritten();
          }}
        />
      )}
      {removing && (
        <UnlinkDialog
          title="Unlink Transaction"
          action="Unlink"
          onUnlink={() => unlink(removing.refundId)}
          onClose={() => setRemoving(null)}
        >
          <p>
            {removing.text} <strong>{removing.from}</strong>? Both stay, and the {name.toLowerCase()} is linked to
            nothing.
          </p>
        </UnlinkDialog>
      )}
    </>
  );
}

type OriginalChooserProps = {
  table: RefundTable;
  row: RefundRow;
  names: RefundNames;
  onClose: (linked: boolean) => void;
};

function OriginalChooser({ table, row, names, onClose }: OriginalChooserProps) {
  const [search, setSearch] = useState('');
  const [found, setFound] = useState<RefundCandidate[]>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    let current = true;
    void Promise.resolve()
      .then(() => window.api.refunds.candidates(table, row.id, search))
      .then((result) => current && setFound(result.ok ? result.data : []))
      .catch(() => current && setFound([]));
    return () => {
      current = false;
    };
  }, [table, row.id, search]);
  const link = async (originalId: number) => {
    setBusy(true);
    setError(null);
    try {
      const result = await window.api.refunds.link(table, row.id, originalId);
      if (result.ok) return onClose(true);
      setError(issuesOf(result.issues));
    } catch (reason) {
      setError(errorText(reason));
    }
    setBusy(false);
  };
  const choices: RecordChoice[] | undefined = found?.map((candidate) => cardOf(table, candidate));
  return (
    <RecordChooser
      title="Link Transaction"
      error={error}
      fee={{
        id: row.id,
        date: row.date,
        amount: row.original_amount,
        currency: row.original_currency,
        type: null,
        description: row.description,
        caption: `This ${names.name.toLowerCase()}`,
      }}
      feeLabel={`This ${names.name.toLowerCase()}`}
      choices={choices}
      onSearch={setSearch}
      onChoose={(choice) => void link(choice.id)}
      busy={busy}
      onClose={() => onClose(false)}
    />
  );
}
