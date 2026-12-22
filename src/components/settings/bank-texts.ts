import { countOf, formatDate, formatDateTime, formatTime } from '../../format/formatters';

export type BankProviderId = 'monobank' | 'wise';

export type BankProblemKind =
  | 'token-missing'
  | 'token-refused'
  | 'throttled'
  | 'offline'
  | 'unreachable'
  | 'bank-error'
  | 'unexpected-answer'
  | 'incomplete';

export type BankProblemView = { kind: BankProblemKind; retry_at: string | null };

export type BankConnectionView = {
  id: number;
  provider: BankProviderId;
  institution_name: string;
  client_name: string;
  accounts_synced: number;
  accounts_total: number;
  syncing: { account: string; from: string; to: string } | null;
  last_sync_at: string | null;
  unread: number;
  problem: BankProblemView | null;
};

export const bankProviderTexts: Record<BankProviderId, { title: string; tokenName: string; tokenUrl: string }> = {
  monobank: { title: 'Monobank', tokenName: 'Token', tokenUrl: 'https://api.monobank.ua/' },
  wise: {
    title: 'Wise',
    tokenName: 'Token',
    tokenUrl: 'https://wise.com/your-account/integrations-and-tools/api-tokens',
  },
};

const seconds = (iso: string) => Date.parse(iso) / 1000;

export function problemText({ kind, retry_at }: BankProblemView, provider: BankProviderId): string {
  const { title } = bankProviderTexts[provider];
  switch (kind) {
    case 'token-missing':
      return 'Token is missing on this computer. Enter it again';
    case 'token-refused':
      return 'Token is not accepted. Change the token';
    case 'throttled':
      return retry_at ? `The bank asks to wait until ${formatTime(seconds(retry_at))}` : 'The bank asks to wait';
    case 'offline':
      return 'No network connection';
    case 'unreachable':
      return `${title} does not answer. Try later`;
    case 'bank-error':
      return `${title} has a problem. Try later`;
    case 'unexpected-answer':
      return `${title} answered in a way the app does not read`;
    case 'incomplete':
      return `${title} gave only a part of the operations. Try later`;
  }
}

export type BankStateText = { kind: 'syncing' | 'problem' | 'connected'; text: string; detail?: string };

export function stateText({ syncing, problem, provider }: BankConnectionView): BankStateText {
  if (syncing) {
    if (!syncing.account) return { kind: 'syncing', text: 'Syncing' };
    const detail = `${formatDate(syncing.from)} - ${formatDate(syncing.to)}`;
    return { kind: 'syncing', text: syncing.account, detail };
  }
  if (problem) return { kind: 'problem', text: problemText(problem, provider) };
  return { kind: 'connected', text: 'Connected' };
}

export function summaryText(connection: BankConnectionView): string {
  const accounts = `${connection.accounts_synced} of ${countOf(connection.accounts_total, 'account')}`;
  const synced = connection.last_sync_at && `synced ${formatDateTime(seconds(connection.last_sync_at))}`;
  return [accounts, synced].filter(Boolean).join(' · ');
}

export function unreadText(unread: number): string {
  return `${countOf(unread, 'operation')} could not be read. Import a statement file to add ${unread === 1 ? 'it' : 'them'}`;
}
