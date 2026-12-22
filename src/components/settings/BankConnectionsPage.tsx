import { useEffect, useState } from 'react';
import { Ellipsis, Plus, RefreshCw, Unplug } from 'lucide-react';
import { ActionMenu, AlertDialog, Button, MessageBox, Spinner } from '../base';
import { BankAccountsDialog } from './BankAccountsDialog';
import type { BankLink } from './BankAccountsDialog';
import type { BankAppAccount, BankMapping } from './bank-mapping';
import { BankTokenDialog } from './BankTokenDialog';
import { ConnectBankDialog } from './ConnectBankDialog';
import type { BankCheckOutcome, BankChoice } from './ConnectBankDialog';
import { stateText, summaryText, unreadText } from './bank-texts';
import type { BankConnectionView, BankProviderId } from './bank-texts';

export type BankCardView = BankConnectionView & { institution_id: number };

export type BankConnectionsView = { unavailable: 'demo' | 'no-encryption' | null; connections: BankCardView[] };

export type BankConnectionsProps = {
  state: BankConnectionsView | null;
  refusal: string | null;
  institutions: { id: number; name: string }[];
  accounts: BankAppAccount[];
  onSync: (id: number) => void;
  onCheck: (provider: BankProviderId, token: string) => Promise<BankCheckOutcome>;
  onConnect: (draft: string, choice: BankChoice) => Promise<string | null>;
  onLoadAccounts: (id: number) => Promise<BankLink[]>;
  onUpdateAccounts: (id: number, mappings: BankMapping[]) => Promise<string | null>;
  onChangeToken: (id: number, token: string) => Promise<string | null>;
  onDisconnect: (id: number) => void;
  importFromOf: (provider: BankProviderId, accountId: number | null) => Promise<string>;
};

const unavailableTexts = {
  demo: 'Bank connections are off while the demo is open',
  'no-encryption': 'This computer cannot encrypt secrets, so a token cannot be saved',
};

type Opened =
  | { kind: 'connect' }
  | { kind: 'accounts'; card: BankCardView; links: BankLink[] }
  | { kind: 'token'; card: BankCardView }
  | { kind: 'disconnect'; card: BankCardView };

export function BankConnectionsPage(props: BankConnectionsProps) {
  const { state, refusal } = props;
  const [opened, setOpened] = useState<Opened | null>(null);
  const [failure, setFailure] = useState<string | null>(null);
  const close = () => setOpened(null);
  if (!state) return refusal ? <MessageBox kind="error">{refusal}</MessageBox> : null;

  const choose = (card: BankCardView, action: string) => {
    if (action === 'token') return setOpened({ kind: 'token', card });
    if (action === 'disconnect') return setOpened({ kind: 'disconnect', card });
    void props.onLoadAccounts(card.id).then(
      (links) => {
        setFailure(null);
        setOpened({ kind: 'accounts', card, links });
      },
      (error: unknown) => setFailure(error instanceof Error ? error.message : String(error)),
    );
  };

  return (
    <>
      {state.unavailable && <MessageBox kind="warning">{unavailableTexts[state.unavailable]}</MessageBox>}
      {state.connections.map((card) => (
        <ConnectionCard
          key={card.id}
          card={card}
          onSync={() => props.onSync(card.id)}
          onAction={(action) => choose(card, action)}
        />
      ))}
      {(refusal ?? failure) && <MessageBox kind="error">{refusal ?? failure}</MessageBox>}
      <div>
        <Button
          variant="secondary"
          icon={Plus}
          disabled={state.unavailable !== null}
          onClick={() => setOpened({ kind: 'connect' })}
        >
          Connect a bank
        </Button>
      </div>
      {opened?.kind === 'connect' && (
        <ConnectBankDialog
          institutions={props.institutions}
          accounts={props.accounts}
          onCheck={props.onCheck}
          onConnect={props.onConnect}
          importFromOf={props.importFromOf}
          onClose={close}
        />
      )}
      {opened?.kind === 'accounts' && (
        <BankAccountsDialog
          links={opened.links}
          accounts={props.accounts}
          institutionId={opened.card.institution_id}
          onSave={(mappings) => props.onUpdateAccounts(opened.card.id, mappings)}
          importFromOf={(accountId) => props.importFromOf(opened.card.provider, accountId)}
          onClose={close}
        />
      )}
      {opened?.kind === 'token' && (
        <BankTokenDialog
          provider={opened.card.provider}
          onSave={(token) => props.onChangeToken(opened.card.id, token)}
          onClose={close}
        />
      )}
      {opened?.kind === 'disconnect' && (
        <AlertDialog
          tone="warning"
          icon={Unplug}
          title={`Disconnect ${opened.card.institution_name}?`}
          onClose={close}
          actions={
            <>
              <Button variant="secondary" onClick={close}>
                Cancel
              </Button>
              <Button
                variant="danger"
                onClick={() => {
                  props.onDisconnect(opened.card.id);
                  close();
                }}
              >
                Disconnect
              </Button>
            </>
          }
        >
          <p>Imported transactions stay</p>
        </AlertDialog>
      )}
    </>
  );
}

function ConnectionCard({
  card,
  onSync,
  onAction,
}: {
  card: BankCardView;
  onSync: () => void;
  onAction: (action: string) => void;
}) {
  const status = stateText(card);
  const retryAt = card.problem?.retry_at ?? null;
  const [, drawAgain] = useState(0);
  useEffect(() => {
    if (retryAt === null) return;
    const left = Date.parse(retryAt) - Date.now();
    if (left <= 0) return;
    const timer = setTimeout(() => drawAgain((times) => times + 1), left + 1);
    return () => clearTimeout(timer);
  }, [retryAt]);
  const cannotSync = card.syncing !== null || card.problem?.kind === 'token-missing' || waits(card);
  return (
    <div
      role="group"
      aria-label={card.institution_name}
      className="flex flex-col gap-3 rounded-lg border border-border bg-surface-muted px-4 py-3"
    >
      <div className="flex items-center justify-between gap-4">
        <p className="font-label min-w-0 truncate text-heading">
          {card.institution_name}
          {card.client_name && <span className="font-body text-text-muted"> {card.client_name}</span>}
        </p>
        {status.kind === 'connected' && <span className="font-caption shrink-0 text-success-text">{status.text}</span>}
      </div>
      <p className="font-body text-text-muted">{summaryText(card)}</p>
      {status.kind === 'syncing' && (
        <div className="flex items-center gap-3">
          <Spinner />
          <div className="flex min-w-0 flex-col">
            <span className="font-body truncate text-text">{status.text}</span>
            {status.detail && <span className="font-caption text-text-muted">{status.detail}</span>}
          </div>
        </div>
      )}
      {status.kind === 'problem' && <MessageBox kind="warning">{status.text}</MessageBox>}
      {card.unread > 0 && <MessageBox kind="warning">{unreadText(card.unread)}</MessageBox>}
      <div className="flex justify-end gap-2">
        <Button variant="secondary" icon={RefreshCw} disabled={cannotSync} onClick={onSync}>
          Sync
        </Button>
        <ActionMenu
          align="end"
          trigger={
            <Button variant="secondary" size="fit" aria-label={`Actions of ${card.institution_name}`}>
              <Ellipsis className="size-4" aria-hidden />
            </Button>
          }
          items={[
            { value: 'accounts', label: 'Account mapping' },
            { value: 'token', label: 'Change token' },
            { value: 'disconnect', label: 'Disconnect' },
          ]}
          onSelect={onAction}
        />
      </div>
    </div>
  );
}

function waits({ problem }: BankCardView): boolean {
  return problem?.retry_at != null && Date.parse(problem.retry_at) > Date.now();
}
