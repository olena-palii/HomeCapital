import { describe, it, expect } from 'vitest';
import { problemText, stateText, summaryText, unreadText } from '../../../src/components/settings/bank-texts';
import type { BankConnectionView, BankProblemKind } from '../../../src/components/settings/bank-texts';
import { formatDate, formatDateTime, formatTime } from '../../../src/format/formatters';

const SYNCED = '2026-12-21T12:05:00.000Z';
const UNTIL = '2026-12-21T16:00:00.000Z';
const seconds = (iso: string) => Date.parse(iso) / 1000;

const connection = (over: Partial<BankConnectionView> = {}): BankConnectionView => ({
  id: 1,
  provider: 'monobank',
  institution_name: 'Monobank',
  client_name: 'Olena P.',
  accounts_synced: 3,
  accounts_total: 4,
  syncing: null,
  last_sync_at: SYNCED,
  unread: 0,
  problem: null,
  ...over,
});

describe('bank texts', () => {
  it('each problem has its text, with the time to wait as the app shows a time', () => {
    const texts: Record<Exclude<BankProblemKind, 'throttled'>, string> = {
      'token-missing': 'Token is missing on this computer. Enter it again',
      'token-refused': 'Token is not accepted. Change the token',
      offline: 'No network connection',
      unreachable: 'Monobank does not answer. Try later',
      'bank-error': 'Monobank has a problem. Try later',
      'unexpected-answer': 'Monobank answered in a way the app does not read',
      incomplete: 'Monobank gave only a part of the operations. Try later',
    };
    for (const [kind, text] of Object.entries(texts))
      expect(problemText({ kind: kind as BankProblemKind, retry_at: null }, 'monobank')).toBe(text);
    expect(problemText({ kind: 'throttled', retry_at: UNTIL }, 'monobank')).toBe(
      `The bank asks to wait until ${formatTime(seconds(UNTIL))}`,
    );
  });

  it('each state has its text: syncing before a problem, a problem before Connected', () => {
    const problem = { kind: 'offline' as const, retry_at: null };
    const syncing = { account: 'black UAH •• 1234', from: '2026-11-01', to: '2026-12-02' };

    expect(stateText(connection({ syncing, problem }))).toEqual({
      kind: 'syncing',
      text: 'black UAH •• 1234',
      detail: `${formatDate('2026-11-01')} - ${formatDate('2026-12-02')}`,
    });
    expect(stateText(connection({ problem }))).toEqual({ kind: 'problem', text: 'No network connection' });
    expect(stateText(connection())).toEqual({ kind: 'connected', text: 'Connected' });
  });

  it('a summary names the synced accounts and the last sync', () => {
    expect(summaryText(connection())).toBe(`3 of 4 accounts · synced ${formatDateTime(seconds(SYNCED))}`);
    expect(summaryText(connection({ last_sync_at: null, accounts_synced: 1, accounts_total: 1 }))).toBe(
      '1 of 1 account',
    );
  });

  it('unreadText counts the operations and says them or it', () => {
    expect(unreadText(3)).toBe('3 operations could not be read. Import a statement file to add them');
    expect(unreadText(1)).toBe('1 operation could not be read. Import a statement file to add it');
  });
});
