import type { BankProblemKind } from '@db';
import { ClientError } from './clients/errors';
import { BankAnswerIncomplete } from './clients/banks/client';
import type { FetchedBankOperation } from './clients/banks/client';
import { fromUtc } from './core/time-zones';
import type { StatementStep } from './transactions';

export type BankProblem = { kind: BankProblemKind; retry_at: string | null };

export type SyncWindow = { from: number; to: number };

const DEFAULT_THROTTLE_WAIT_MS = 15 * 60_000;
const TOKEN_REFUSED_STATUSES = [401, 403];

const STEP_COLUMNS = {
  account: 'account_id',
  date: 'date',
  time: 'time',
  amount: 'original_amount',
  currency: 'original_currency',
  description: 'bank_description',
  id: 'bank_transaction_id',
  status: 'bank_status',
  comment: 'bank_reference',
  mcc: 'bank_category',
  purchase_amount: 'bank_original_amount',
  purchase_currency: 'bank_original_currency',
  commission: 'bank_commission_amount',
  balance: 'bank_balance_after',
  counterparty: 'bank_counterparty',
  counterparty_account: 'bank_counterparty_account',
  direction: 'bank_direction',
  type: 'bank_transaction_type',
};

export function syncWindows(start: number, end: number, size: number): SyncWindow[] {
  const windows: SyncWindow[] = [];
  for (let from = start; from < end; from += size) windows.push({ from, to: Math.min(from + size, end) });
  return windows;
}

const cellOf = (value: string | number | null | undefined): string => (value == null ? '' : String(value));

export function statementStepOf(
  operations: FetchedBankOperation[],
  account: { id: number; currency: string | null },
  provider: { title: string; timeZone: string },
): StatementStep {
  const rows = operations.map((operation) => {
    const { date, time } = fromUtc(operation.time, provider.timeZone);
    return [
      account.id,
      date,
      time,
      operation.amount,
      operation.currency ?? account.currency,
      operation.description,
      operation.id,
      operation.status ?? (operation.pending ? 'pending' : 'booked'),
      operation.comment,
      operation.mcc,
      operation.purchase?.amount,
      operation.purchase?.currency,
      operation.commission,
      operation.balance_after,
      operation.counterparty,
      operation.counterparty_account,
      operation.direction,
      operation.type,
    ].map(cellOf);
  });
  return { name: provider.title, rows: [Object.keys(STEP_COLUMNS), ...rows], columns: STEP_COLUMNS };
}

export function problemOf(error: unknown, now: number, stored: BankProblem | null): BankProblem {
  const without = (kind: BankProblemKind): BankProblem => ({ kind, retry_at: null });
  if (error instanceof BankAnswerIncomplete) return without('incomplete');
  if (!(error instanceof ClientError)) throw error;
  switch (error.kind) {
    case 'throttled': {
      const until = now * 1000 + (error.throttleWaitMs ?? DEFAULT_THROTTLE_WAIT_MS);
      return { kind: 'throttled', retry_at: new Date(until).toISOString() };
    }
    case 'cooldown':
      return stored ?? without('unreachable');
    case 'offline':
      return without('offline');
    case 'unreachable':
      return without('unreachable');
    case 'server':
      return without('bank-error');
    case 'client':
      return without(TOKEN_REFUSED_STATUSES.includes(error.status ?? 0) ? 'token-refused' : 'unexpected-answer');
  }
}
