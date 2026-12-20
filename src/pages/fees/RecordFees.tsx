import { useEffect, useState } from 'react';
import type { FeeItem, FeeRecordTable, RecordFees as Fees } from '@services';
import { FeeChooser, FeesSection, usePanelLoad } from '../../components/data';
import type { FeeChoice, FeeLine } from '../../components/data';
import { formatAmount } from '../../format/formatters';
import { feeKinds, feeTypeLabel } from './feeTypes';
import type { FeeKind } from './feeTypes';
import { UnlinkDialog } from './UnlinkDialog';

const serviceOfItemKind = { commission: 'commissions', tax: 'taxes' } as const;

const errorText = (reason: unknown) => (reason instanceof Error ? reason.message : String(reason));
const issuesOf = (issues: { message: string }[]) => issues.map((issue) => issue.message).join('; ');

const workedOutOrFollowsItsOriginal = (item: FeeItem) => item.kind === 'hidden' || item.follows;

const lineOf = (item: FeeItem): FeeLine => ({
  key: item.kind === 'hidden' ? 'hidden' : `${item.kind}-${item.id}`,
  date: item.date,
  kind: item.kind === 'hidden' ? 'Hidden fee' : feeKinds[serviceOfItemKind[item.kind]].title,
  type: item.kind === 'hidden' ? null : feeTypeLabel(serviceOfItemKind[item.kind], item.type, item.external),
  amount: item.original_amount,
  currency: item.original_currency,
  fixed: workedOutOrFollowsItsOriginal(item),
});

export type RecordFeesProps = {
  table: FeeRecordTable;
  id: number;
  noun: string;
  currency?: string;
  version?: unknown;
};

export function RecordFees({ table, id, noun, currency, version }: RecordFeesProps) {
  const [ownWrites, setOwnWrites] = useState(0);
  const [adding, setAdding] = useState<FeeKind | null>(null);
  const [removing, setRemoving] = useState<FeeItem | null>(null);
  const { data: shown, loaded: loadedForThisRecord } = usePanelLoad(id, async (): Promise<Fees> => {
    const none = { items: [], percent: null };
    try {
      const result = await window.api.fees.of(table, id, currency);
      return result.ok ? result.data : none;
    } catch {
      return none;
    }
  }, [table, currency, version, ownWrites]);

  const unlink = async (item: FeeItem): Promise<string | null> => {
    if (item.kind === 'hidden' || item.id === null) return null;
    try {
      const result = await window.api.fees.unlink(serviceOfItemKind[item.kind], [item.id]);
      if (!result.ok) return issuesOf(result.issues);
    } catch (reason) {
      return errorText(reason);
    }
    setRemoving(null);
    setOwnWrites((count) => count + 1);
    return null;
  };

  return (
    <>
      <FeesSection
        lines={shown?.items.map(lineOf)}
        percent={shown?.percent ?? null}
        onAdd={setAdding}
        onRemove={(key) =>
          loadedForThisRecord && setRemoving(shown?.items.find((item) => lineOf(item).key === key) ?? null)
        }
      />
      {adding && (
        <RecordFeeChooser
          kind={adding}
          table={table}
          id={id}
          noun={noun}
          onClose={(added) => {
            setAdding(null);
            if (added) setOwnWrites((count) => count + 1);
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
              {feeKinds[serviceOfItemKind[removing.kind]].title} {formatAmount(removing.original_amount)}{' '}
              {removing.original_currency}
            </strong>{' '}
            from this {noun}? The {feeKinds[serviceOfItemKind[removing.kind]].noun} stays in{' '}
            {feeKinds[serviceOfItemKind[removing.kind]].page}, linked to nothing.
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
  onClose: (added: boolean) => void;
};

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
      return errorText(reason);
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
