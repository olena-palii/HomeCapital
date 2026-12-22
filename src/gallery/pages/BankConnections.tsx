import { useState } from 'react';
import { Button } from '../../components/base';
import { BankAccountsDialog, BankConnectionsPage, BankTokenDialog, ConnectBankDialog } from '../../components/settings';
import type { BankConnectionsProps } from '../../components/settings';
import { accounts, banksWith, card, institutions, links, unreadCard, wiseCard } from './gallery-banks';

const states: { name: string; props: BankConnectionsProps }[] = [
  { name: 'Connected', props: banksWith([card]) },
  {
    name: 'Syncing',
    props: banksWith([{ ...card, syncing: { account: 'black UAH •• 1234', from: '2026-11-01', to: '2026-12-02' } }]),
  },
  { name: 'Problem', props: banksWith([{ ...card, problem: { kind: 'token-refused', retry_at: null } }]) },
  { name: 'Wise', props: banksWith([wiseCard]) },
  { name: 'Unread operations', props: banksWith([unreadCard]) },
  { name: 'Demo open', props: banksWith([], 'demo') },
  { name: 'No encryption', props: banksWith([], 'no-encryption') },
];

type OpenDialog = 'connect' | 'accounts' | 'token' | null;

export function BankConnectionsGalleryPage() {
  const [dialog, setDialog] = useState<OpenDialog>(null);
  const given = banksWith([card]);
  const close = () => setDialog(null);
  return (
    <div className="flex flex-col gap-6">
      {states.map(({ name, props }) => (
        <section key={name} aria-label={name} className="flex max-w-120 flex-col gap-3">
          <h2 className="font-label text-heading">{name}</h2>
          <BankConnectionsPage {...props} />
        </section>
      ))}
      <div className="flex flex-wrap gap-2">
        <Button variant="secondary" onClick={() => setDialog('connect')}>
          Open connect dialog
        </Button>
        <Button variant="secondary" onClick={() => setDialog('accounts')}>
          Open account mapping
        </Button>
        <Button variant="secondary" onClick={() => setDialog('token')}>
          Open change token
        </Button>
      </div>
      {dialog === 'connect' && (
        <ConnectBankDialog
          institutions={institutions}
          accounts={accounts}
          onCheck={given.onCheck}
          onConnect={given.onConnect}
          importFromOf={given.importFromOf}
          onClose={close}
        />
      )}
      {dialog === 'accounts' && (
        <BankAccountsDialog
          links={links}
          accounts={accounts}
          institutionId={1}
          onSave={() => Promise.resolve(null)}
          importFromOf={(accountId) => given.importFromOf('monobank', accountId)}
          onClose={close}
        />
      )}
      {dialog === 'token' && (
        <BankTokenDialog provider="monobank" onSave={() => Promise.resolve(null)} onClose={close} />
      )}
    </div>
  );
}
