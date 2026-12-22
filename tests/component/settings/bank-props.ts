import { vi } from 'vitest';
import type { BankCardView, BankConnectionsProps, BankOffer } from '../../../src/components/settings';

export const connection = (over: Partial<BankCardView> = {}): BankCardView => ({
  id: 1,
  provider: 'monobank',
  institution_id: 5,
  institution_name: 'Monobank',
  client_name: 'Olena P.',
  accounts_synced: 3,
  accounts_total: 4,
  syncing: null,
  last_sync_at: '2026-12-21T12:05:00.000Z',
  unread: 0,
  problem: null,
  ...over,
});

export const offer = (over: Partial<BankOffer> = {}): BankOffer => ({
  provider_account_id: 'uah',
  kind: 'account',
  label: 'black UAH •• 1234',
  currency: 'UAH',
  suggested_account_id: null,
  suggested_from: '2026-11-20',
  ...over,
});

export function bankProps(over: Partial<BankConnectionsProps> = {}): BankConnectionsProps {
  return {
    state: { unavailable: null, connections: [connection()] },
    refusal: null,
    institutions: [],
    accounts: [],
    onSync: vi.fn(),
    onCheck: vi.fn(() => Promise.resolve({ ok: false as const, refusal: 'Not stubbed' })),
    onConnect: vi.fn(() => Promise.resolve(null)),
    onLoadAccounts: vi.fn(() => Promise.resolve([])),
    onUpdateAccounts: vi.fn(() => Promise.resolve(null)),
    onChangeToken: vi.fn(() => Promise.resolve(null)),
    onDisconnect: vi.fn(),
    importFromOf: vi.fn(() => Promise.resolve('2026-12-06')),
    ...over,
  };
}
