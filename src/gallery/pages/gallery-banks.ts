import type { BankCardView, BankConnectionsProps, BankLink } from '../../components/settings';

export const card: BankCardView = {
  id: 1,
  provider: 'monobank',
  institution_id: 1,
  institution_name: 'Monobank',
  client_name: 'Olena P.',
  accounts_synced: 3,
  accounts_total: 4,
  syncing: null,
  last_sync_at: '2026-12-21T12:05:00.000Z',
  unread: 0,
  problem: null,
};

export const wiseCard: BankCardView = {
  ...card,
  id: 2,
  provider: 'wise',
  institution_id: 2,
  institution_name: 'Wise',
  client_name: 'Olena Test',
  accounts_synced: 1,
  accounts_total: 1,
};

export const unreadCard: BankCardView = { ...wiseCard, id: 3, unread: 3 };

export const links: BankLink[] = [
  {
    provider_account_id: 'uah',
    kind: 'account',
    label: 'black UAH •• 1234',
    currency: 'UAH',
    suggested_account_id: 1,
    suggested_from: '2026-12-06',
    account_id: 1,
    sync_from: '2026-12-06',
  },
  {
    provider_account_id: 'jar',
    kind: 'jar',
    label: 'Car',
    currency: 'UAH',
    suggested_account_id: null,
    suggested_from: '2026-11-20',
    account_id: null,
    sync_from: '2026-11-20',
  },
  {
    provider_account_id: 'odd',
    kind: 'account',
    label: 'white',
    currency: null,
    suggested_account_id: null,
    suggested_from: '2026-11-20',
    account_id: null,
    sync_from: '2026-11-20',
  },
];

export const institutions = [{ id: 1, name: 'Monobank' }];
export const accounts = [{ id: 1, name: 'Black', institution_id: 1, currency: 'UAH' }];

export const banksWith = (
  connections: BankCardView[],
  unavailable: 'demo' | 'no-encryption' | null = null,
): BankConnectionsProps => ({
  state: { unavailable, connections },
  refusal: null,
  institutions,
  accounts,
  onSync: () => undefined,
  onCheck: () => Promise.resolve({ ok: true, draft: { draft: 'gallery', client_name: 'Olena P.', accounts: links } }),
  onConnect: () => Promise.resolve(null),
  onLoadAccounts: () => Promise.resolve(links),
  onUpdateAccounts: () => Promise.resolve(null),
  onChangeToken: () => Promise.resolve('Token is not accepted. Change the token'),
  onDisconnect: () => undefined,
  importFromOf: () => Promise.resolve('2026-12-06'),
});

export function useGalleryBanks(): BankConnectionsProps {
  return banksWith([card]);
}
