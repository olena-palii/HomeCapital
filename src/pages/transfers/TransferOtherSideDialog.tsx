import { useEffect, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import type { TransferCandidate, TransferListRow } from '@services';
import { Button, CutText, Dialog, DialogBody, DialogFooter, MessageBox, TextInput } from '../../components/base';
import { formatDate } from '../../format/formatters';
import { classes } from '../../styles/classes';
import { PINNED } from '../../components/data/pinned';
import type { AccountChoice } from '@services';
import { AccountLabel } from '../accounts/AccountLabel';
import { candidateAmount, sideAmount } from './transfers';

export type TransferOtherSideDialogProps = {
  transfer: TransferListRow;
  onClose: (saved: boolean) => void;
};

function accountLabel(account: AccountChoice) {
  return (
    <AccountLabel
      institutionName={account.institution_name}
      institutionKind={account.institution_kind}
      name={account.name}
      currency={account.currency}
      accountNumber={account.account_number}
      iban={account.iban}
      inline
    />
  );
}

const marginCompletingGapUnderValues = 'mt-1';

export type TransferCardProps = {
  account: AccountChoice | null;
  date: string;
  amount: string;
  approx?: string | null;
  description?: string | null;
  action: ReactNode;
};

export function TransferCard({ account, date, amount, approx, description, action }: TransferCardProps) {
  return (
    <li className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-1 rounded-md border border-border bg-surface-muted px-3 py-2">
      <CutText className="font-label text-heading">{account ? accountLabel(account) : ''}</CutText>
      <span className="font-numeric font-caption justify-self-end whitespace-nowrap text-text-muted">
        {formatDate(date)}
      </span>
      <span className="flex min-w-0 flex-wrap items-baseline gap-x-1">
        <span className="font-numeric font-semibold whitespace-nowrap text-heading">{amount}</span>
        {approx && <span className="font-label whitespace-nowrap text-text-muted">≈ {approx}</span>}
      </span>
      {action}
      {description && (
        <p className={classes('font-caption col-span-2 break-words text-text-muted', marginCompletingGapUnderValues)}>
          {description}
        </p>
      )}
    </li>
  );
}

const cardOf = (transfer: TransferListRow) => ({
  account: transfer.from ?? transfer.to,
  date: transfer.date,
  amount: candidateAmount(transfer),
  description: transfer.sent_description ?? transfer.received_description,
});

const SEARCH_DELAY_MS_AS_TABLE_SEARCH = 300;

export function TransferOtherSideDialog({ transfer, onClose }: TransferOtherSideDialogProps) {
  const both = transfer.outgoing_id !== null && transfer.incoming_id !== null;
  const ownCurrency = transfer.sent_currency ?? transfer.received_currency;
  const [search, setSearch] = useState('');
  const [candidates, setCandidates] = useState<TransferCandidate[]>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [debouncedTerm, setTerm] = useState('');
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const typeSearch = (text: string) => {
    setSearch(text);
    clearTimeout(timer.current);
    if (text === '') setTerm('');
    else timer.current = setTimeout(() => setTerm(text), SEARCH_DELAY_MS_AS_TABLE_SEARCH);
  };
  useEffect(() => () => clearTimeout(timer.current), []);

  useEffect(() => {
    if (both) return;
    let current = true;
    void window.api.transfers
      .candidates(transfer.id, debouncedTerm)
      .then((result) => {
        if (!current) return;
        setCandidates(result.ok ? result.data : []);
        setError(result.ok ? null : result.issues.map((issue) => issue.message).join('; '));
      })
      .catch((reason: unknown) => {
        if (!current) return;
        setCandidates([]);
        setError(reason instanceof Error ? reason.message : String(reason));
      });
    return () => {
      current = false;
    };
  }, [both, transfer.id, debouncedTerm]);

  const run = async (write: () => Promise<{ ok: boolean; issues?: { message: string }[] }>) => {
    setBusy(true);
    setError(null);
    try {
      const result = await write();
      if (result.ok) return onClose(true);
      setError((result.issues ?? []).map((issue) => issue.message).join('; '));
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : String(reason));
    }
    setBusy(false);
  };

  if (both)
    return (
      <Dialog title="Split Transfer" onClose={() => onClose(false)} busy={busy}>
        <DialogBody>
          <p className="text-text">
            This transfer has both sides. Split makes two transfers of it: one with what was sent from the From account,
            and one with what was received on the To account.
          </p>
          {error && <MessageBox kind="error">{error}</MessageBox>}
        </DialogBody>
        <DialogFooter>
          <Button variant="secondary" onClick={() => onClose(false)} disabled={busy}>
            Cancel
          </Button>
          <Button
            variant="primary"
            onClick={() => void run(() => window.api.transfers.split(transfer.id))}
            disabled={busy}
          >
            Split
          </Button>
        </DialogFooter>
      </Dialog>
    );

  return (
    <Dialog title="Link Transfer" onClose={() => onClose(false)} busy={busy}>
      <DialogBody>
        <div className="flex flex-col">
          <div className={classes('flex flex-col gap-4 bg-surface pb-4', PINNED)}>
            <ul aria-label="This transfer" className="flex flex-col">
              <TransferCard
                {...cardOf(transfer)}
                action={<span className="font-caption justify-self-end text-text-muted">This transfer</span>}
              />
            </ul>
            <TextInput
              label="Search"
              placeholder="Search by date, amount, account, or description..."
              value={search}
              onChange={typeSearch}
            />
          </div>
          {error && (
            <div className="pb-4">
              <MessageBox kind="error">{error}</MessageBox>
            </div>
          )}
          {candidates?.length === 0 && !error && <p className="text-text-faint">No matching transfers</p>}
          {candidates && candidates.length > 0 && (
            <ol aria-label="Matching transfers" className="flex flex-col gap-2">
              {candidates.map((candidate) => (
                <TransferCard
                  key={candidate.id}
                  {...cardOf(candidate)}
                  approx={sideAmount(candidate.approx_amount, ownCurrency)}
                  action={
                    <Button
                      variant="secondary"
                      className="justify-self-end"
                      onClick={() => void run(() => window.api.transfers.merge(transfer.id, candidate.id))}
                      disabled={busy}
                    >
                      Merge
                    </Button>
                  }
                />
              ))}
            </ol>
          )}
        </div>
      </DialogBody>
      <DialogFooter>
        <Button variant="secondary" onClick={() => onClose(false)} disabled={busy}>
          Close
        </Button>
      </DialogFooter>
    </Dialog>
  );
}
