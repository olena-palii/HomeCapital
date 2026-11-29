import { useEffect, useState } from 'react';
import type { FeeItem, FeeRecordTable, RecordFees as Fees } from '@services';
import { FeeChooser, FeesSection } from '../../components/data';
import type { FeeChoice, FeeLine } from '../../components/data';
import { formatAmount } from '../../format/formatters';
import { feeKinds, feeTypeLabel } from './feeTypes';
import type { FeeKind } from './feeTypes';
import { UnlinkDialog } from './UnlinkDialog';

/** The service of a linked fee, by its kind as an item of a record has it. */
const kindOf = { commission: 'commissions', tax: 'taxes' } as const;

/** The messages of a failed answer, or of a thrown error, as one text. */
const messageOf = (reason: unknown) => (reason instanceof Error ? reason.message : String(reason));
const issuesOf = (issues: { message: string }[]) => issues.map((issue) => issue.message).join('; ');

/** An item of a record as a line of the section. */
const lineOf = (item: FeeItem): FeeLine => ({
  key: item.kind === 'hidden' ? 'hidden' : `${item.kind}-${item.id}`,
  date: item.date,
  kind: item.kind === 'hidden' ? 'Hidden fee' : feeKinds[kindOf[item.kind]].title,
  type: item.kind === 'hidden' ? null : feeTypeLabel(kindOf[item.kind], item.type, item.external),
  amount: item.original_amount,
  currency: item.original_currency,
  // The hidden fee is worked out, and a linked refund follows its original: neither is removed here.
  fixed: item.kind === 'hidden' || item.follows,
});

export type RecordFeesProps = {
  /** The table of the record. */
  table: FeeRecordTable;
  /** The id of the record. */
  id: number;
  /** The record in the singular, as the confirmation names it: "transfer". */
  noun: string;
  /** The currency the percent is worked out in: the one of the header. */
  currency?: string;
  /** Anything that is new when the record may have changed, such as the answer of the list: the fees load again. */
  version?: unknown;
};

/**
 * The fees of a record in its details panel (user-interface.md 4.1, Fees): the section, the chooser of the stored
 * commissions or taxes its buttons open, and the confirmation of removing one. Adding and removing write at once.
 */
export function RecordFees({ table, id, noun, currency, version }: RecordFeesProps) {
  const [fees, setFees] = useState<{ id: number; data: Fees }>();
  // Counts the writes of the section itself, each of which loads the fees again.
  const [written, setWritten] = useState(0);
  const [adding, setAdding] = useState<FeeKind | null>(null);
  const [removing, setRemoving] = useState<FeeItem | null>(null);
  useEffect(() => {
    let current = true;
    const none = { items: [], percent: null };
    void Promise.resolve()
      .then(() => window.api.fees.of(table, id, currency))
      .then((result) => current && setFees({ id, data: result.ok ? result.data : none }))
      .catch(() => current && setFees({ id, data: none }));
    return () => {
      current = false;
    };
  }, [table, id, currency, version, written]);
  // The fees of the record before stay while those of this one load, so the section never empties and fills again
  // and its buttons do not move. Until they are loaded nothing is removed through them.
  const shown = fees?.data;
  const loaded = fees?.id === id;

  /** Unlinks a fee of the record; resolves to why it failed, or to `null` when done. */
  const unlink = async (item: FeeItem): Promise<string | null> => {
    if (item.kind === 'hidden' || item.id === null) return null;
    try {
      const result = await window.api.fees.unlink(kindOf[item.kind], [item.id]);
      if (!result.ok) return issuesOf(result.issues);
    } catch (reason) {
      return messageOf(reason);
    }
    setRemoving(null);
    setWritten((count) => count + 1);
    return null;
  };

  return (
    <>
      <FeesSection
        lines={shown?.items.map(lineOf)}
        percent={shown?.percent ?? null}
        onAdd={setAdding}
        onRemove={(key) => loaded && setRemoving(shown?.items.find((item) => lineOf(item).key === key) ?? null)}
      />
      {adding && (
        <RecordFeeChooser
          kind={adding}
          table={table}
          id={id}
          noun={noun}
          onClose={(added) => {
            setAdding(null);
            if (added) setWritten((count) => count + 1);
          }}
        />
      )}
      {removing && removing.kind !== 'hidden' && (
        <UnlinkDialog
          title="Remove Fee"
          action="Remove"
          onUnlink={() => unlink(removing)}
          onClose={() => setRemoving(null)}
        >
          <p>
            Remove{' '}
            <strong>
              {feeKinds[kindOf[removing.kind]].title} {formatAmount(removing.original_amount)}{' '}
              {removing.original_currency}
            </strong>{' '}
            from this {noun}? The {feeKinds[kindOf[removing.kind]].noun} stays in {feeKinds[kindOf[removing.kind]].page}
            , linked to nothing.
          </p>
        </UnlinkDialog>
      )}
    </>
  );
}

type RecordFeeChooserProps = {
  kind: FeeKind;
  table: FeeRecordTable;
  id: number;
  noun: string;
  /** Called when the chooser closes; `added` after fees were added. */
  onClose: (added: boolean) => void;
};

/** The chooser of the stored commissions or taxes of a record: loads the candidates and links the picked ones. */
function RecordFeeChooser({ kind, table, id, noun, onClose }: RecordFeeChooserProps) {
  const [search, setSearch] = useState('');
  const [choices, setChoices] = useState<FeeChoice[]>();
  useEffect(() => {
    let current = true;
    void Promise.resolve()
      .then(() => window.api.fees.candidates(kind, table, id, search))
      .then((result) => {
        if (!current) return;
        const items = result.ok ? result.data : [];
        setChoices(
          items.map((item) => ({
            id: item.id as number,
            date: item.date,
            amount: item.original_amount,
            currency: item.original_currency,
            type: feeTypeLabel(kind, item.type, item.external),
            description: item.description,
          })),
        );
      })
      .catch(() => current && setChoices([]));
    return () => {
      current = false;
    };
  }, [kind, table, id, search]);
  const add = async (ids: number[]) => {
    try {
      const result = await window.api.fees.link(kind, ids, table, id);
      if (!result.ok) return issuesOf(result.issues);
    } catch (reason) {
      return messageOf(reason);
    }
    onClose(true);
    return null;
  };
  const { title, page } = feeKinds[kind];
  return (
    <FeeChooser
      title={`Add ${title}`}
      hint={
        kind === 'taxes'
          ? `Withholding taxes linked to nothing, on the date and in the currency of what the ${noun} received, below half of that amount. Search finds later taxes in that currency, up to that amount.`
          : `${page} linked to nothing, on the date and in the currency of the ${noun}. Search finds later commissions in the same currency.`
      }
      emptyText={`No matching ${page.toLowerCase()}`}
      choices={choices}
      onSearch={setSearch}
      onAdd={add}
      onClose={() => onClose(false)}
    />
  );
}
