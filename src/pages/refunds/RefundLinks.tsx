import { useEffect, useState } from 'react';
import type { RecordRefunds, RefundCandidate, RefundTable } from '@services';
import { FeesSection, ForSection, RecordChooser } from '../../components/data';
import type { FeeLine, RecordChoice } from '../../components/data';
import { formatAmount } from '../../format/formatters';
import { feeTypeLabel } from '../fees/feeTypes';
import { UnlinkDialog } from '../fees/UnlinkDialog';

/** The messages of a failed answer, or of a thrown error, as one text. */
const messageOf = (reason: unknown) => (reason instanceof Error ? reason.message : String(reason));
const issuesOf = (issues: { message: string }[]) => issues.map((issue) => issue.message).join('; ');

/** How a page names its refunds: "Refund" and "Refunds" of an "expense". */
export type RefundNames = {
  /** A record with an amount below zero: "Refund", "Return", "Reversal". */
  name: string;
  /** Several of them, as the title of their section: "Refunds". */
  plural: string;
  /** A record of the page in the singular: "expense". */
  noun: string;
};

/** A listed record of a page with refunds, as far as its links go. */
export type RefundRow = {
  id: number;
  date: string;
  original_amount: number;
  original_currency: string;
  description: string | null;
  refund_of_id: number | null;
};

/** What a card shows of a record another one is linked to. */
type Linked = {
  id: number;
  label: string;
  /** Whether a tax or a commission was taken before the money reached any account. */
  external?: boolean;
  date: string;
  original_amount: number;
  original_currency: string;
  description: string | null;
};

/**
 * What names a record on its page. The backend names a commission and a tax by their stored type: the page names
 * the type "Social", not "social", and an External one as the fees of a record do.
 */
const labelOf = (table: RefundTable, { label, external }: Pick<Linked, 'label' | 'external'>) =>
  table === 'commissions' || table === 'taxes' ? (feeTypeLabel(table, label, external) ?? label) : label;

/** A record another one is linked to, as a card. */
const cardOf = (table: RefundTable, record: Linked) => ({
  id: record.id,
  label: labelOf(table, record),
  parts: [{ date: record.date, amount: record.original_amount, currency: record.original_currency }],
  description: record.description,
});

const titleCase = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

export type RefundLinksProps = {
  /** The table of the record. */
  table: RefundTable;
  /** The record, as its listed row has it. */
  row: RefundRow;
  names: RefundNames;
  /** Anything that is new when the record may have changed, such as the answer of the list: the links load again. */
  version?: unknown;
  /** Called after a link was made or taken away: the rows load again. */
  onWritten: () => void;
};

/**
 * The links of a record to the refunds of its page, in its details panel (user-interface.md 4.1, Refunds). A refund
 * has the section of the record it gives back, with Link, which opens the chooser of records, and the confirmation
 * of unlinking. A record that has refunds lists them, with the share given back and a button that unlinks each.
 * Linking and unlinking write at once.
 */
export function RefundLinks({ table, row, names, version, onWritten }: RefundLinksProps) {
  const { id } = row;
  const { name, plural, noun } = names;
  const [links, setLinks] = useState<{ id: number; data: RecordRefunds }>();
  const [linking, setLinking] = useState(false);
  /** What is being unlinked: the original of this refund, or one of the refunds of this record. */
  const [removing, setRemoving] = useState<{ refundId: number; text: string; from: string } | null>(null);
  useEffect(() => {
    let current = true;
    const none = { original: null, items: [], percent: null };
    void Promise.resolve()
      .then(() => window.api.refunds.of(table, id))
      .then((result) => current && setLinks({ id, data: result.ok ? result.data : none }))
      .catch(() => current && setLinks({ id, data: none }));
    return () => {
      current = false;
    };
  }, [table, id, version]);
  // The links of the record before stay while those of this one load, so the sections never empty and fill again
  // and what is under them does not move. Until they are loaded nothing is unlinked through them.
  const shown = links?.data;
  const loaded = links?.id === id;
  const isRefund = row.original_amount < 0;

  /** Unlinks a refund; resolves to why it failed, or to `null` when done. */
  const unlink = async (refundId: number): Promise<string | null> => {
    try {
      const result = await window.api.refunds.unlink(table, [refundId]);
      if (!result.ok) return issuesOf(result.issues);
    } catch (reason) {
      return messageOf(reason);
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
    // As a fee of a record: the name, the amount, and the date. The panel has no room for a description.
    type: null,
    // Under the name of the section the minus says nothing: a line is written as a fee is, without it.
    amount: Math.abs(item.original_amount),
    currency: item.original_currency,
  }));

  return (
    <>
      {isRefund && shown && (
        <ForSection
          title={`${name} For`}
          // The table of the record is the one of the page: the card is the one the chooser draws.
          record={shown.original && cardOf(table, shown.original)}
          onLink={() => setLinking(true)}
          onRemove={() =>
            loaded &&
            shown.original &&
            setRemoving({
              refundId: id,
              text: `Unlink this ${name.toLowerCase()} from`,
              from: `${titleCase(noun)} ${labelOf(table, shown.original)} ${amountOf(shown.original)}`,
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
            if (loaded && item)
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
  /** Called when the chooser closes; `linked` after a record was linked. */
  onClose: (linked: boolean) => void;
};

/** The chooser of the record a refund gives back: loads the records the refund may be of, and links one. */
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
      setError(messageOf(reason));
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
