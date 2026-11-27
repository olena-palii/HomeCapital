import { useEffect, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import type { TransferCandidate, TransferListRow } from '@services';
import { Button, CutText, Dialog, DialogBody, DialogFooter, MessageBox, TextInput } from '../components/base';
import { formatDate } from '../format/formatters';
import { classes } from '../styles/classes';
import type { AccountChoice } from '@services';
import { AccountLabel } from './AccountLabel';
import { candidateAmount, sideAmount } from './transfers';

export type TransferOtherSideDialogProps = {
  /** The transfer whose other side the dialog finds, or that it splits. */
  transfer: TransferListRow;
  /** Called when the dialog closes; `saved` after a merge or a split. */
  onClose: (saved: boolean) => void;
};

/** The account of a candidate as the tables write it, with the icon of a card and its last four digits. */
function accountLabel(account: AccountChoice) {
  return (
    <AccountLabel
      institutionName={account.institution_name}
      institutionKind={account.institution_kind}
      name={account.name}
      type={account.type}
      currency={account.currency}
      lastFour={account.last_four}
      inline
    />
  );
}

export type TransferCardProps = {
  /** The account of the only side of the transfer. */
  account: AccountChoice | null;
  /** The date of the transfer, `YYYY-MM-DD`. */
  date: string;
  /** The amount with the code of its currency: `147,820.05 UAH`. */
  amount: string;
  /** The amount in another currency, written after the amount: `147,820.05 UAH ≈ 3,507.00 USD`. */
  approx?: string | null;
  /** Shown whole under the values. */
  description?: string | null;
  /** What stands at the right of the amount: a button, or a text. */
  action: ReactNode;
};

/**
 * A one-sided transfer as a card: its account and its date, its amount and what the caller puts at the right, and
 * under them its description, whole, when it has one.
 */
export function TransferCard({ account, date, amount, approx, description, action }: TransferCardProps) {
  return (
    <li className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-1 rounded-md border border-border bg-surface-muted px-3 py-2">
      <CutText className="font-label text-heading">{account ? accountLabel(account) : ''}</CutText>
      <span className="font-numeric font-caption justify-self-end whitespace-nowrap text-text-muted">
        {formatDate(date)}
      </span>
      <span className="flex min-w-0 flex-wrap items-baseline gap-x-1">
        <span className="font-numeric font-semibold whitespace-nowrap text-heading">{amount}</span>
        {/* As the last four digits of an account. */}
        {approx && <span className="font-label whitespace-nowrap text-text-muted">≈ {approx}</span>}
      </span>
      {action}
      {/* 8px under the values: the grid gives 4px, the margin the rest. */}
      {description && <p className="font-caption col-span-2 mt-1 break-words text-text-muted">{description}</p>}
    </li>
  );
}

/** What the card of a one-sided transfer shows of it. */
const cardOf = (transfer: TransferListRow) => ({
  account: transfer.from ?? transfer.to,
  date: transfer.date,
  amount: candidateAmount(transfer),
  description: transfer.sent_description ?? transfer.received_description,
});

/** How long after the last keystroke the candidates are asked for, in ms; as the search of a table. */
const SEARCH_DELAY = 300;

/** From a window 560px high: stays at the top of the body of the dialog, over what scrolls. */
const PINNED =
  '[@media(min-height:560px)]:sticky [@media(min-height:560px)]:-top-4 [@media(min-height:560px)]:z-10 [@media(min-height:560px)]:-mt-4 [@media(min-height:560px)]:pt-4';

/**
 * The other side of a transfer (user-interface.md 5.16). For a transfer with one side, Link Transfer: the transfer
 * itself as a card, a search field, and the one-sided transfers it can be merged with, closest amount first, as a
 * list of such cards, each with Merge. For a transfer with both sides: Split, which makes two one-sided transfers
 * of it.
 */
export function TransferOtherSideDialog({ transfer, onClose }: TransferOtherSideDialogProps) {
  const both = transfer.outgoing_id !== null && transfer.incoming_id !== null;
  const ownCurrency = transfer.sent_currency ?? transfer.received_currency;
  const [search, setSearch] = useState('');
  // `undefined` while the candidates load.
  const [candidates, setCandidates] = useState<TransferCandidate[]>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // The text the candidates are asked for: what is typed, 300 ms after the last keystroke, at once when cleared.
  const [term, setTerm] = useState('');
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const type = (text: string) => {
    setSearch(text);
    clearTimeout(timer.current);
    if (text === '') setTerm('');
    else timer.current = setTimeout(() => setTerm(text), SEARCH_DELAY);
  };
  useEffect(() => () => clearTimeout(timer.current), []);

  useEffect(() => {
    if (both) return;
    let current = true;
    void window.api.transfers
      .candidates(transfer.id, term)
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
  }, [both, transfer.id, term]);

  /** Runs a merge or a split; closes the dialog when it worked, shows why when it did not. */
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
          {/*
            The transfer the other side is looked for, as a card of the list, so the two are compared at a glance.
            In a window high enough for it, the search, and a card of the list, it and the search stay in place
            while the list scrolls under them: they cover the padding of the body above and the gap below.
          */}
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
              onChange={type}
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
                    // As wide as its text, whatever stands above it.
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
