import type { AccountChoice, TransferDto, TransferListRow } from '@services';
import { formatAmount } from '../../format/formatters';

export type TransferType = TransferDto['type'];

export type TransferValues = {
  type: TransferType;
  from_account_id: string;
  sent_amount: string;
  sent_currency: string;
  sent_date: string;
  sent_description: string;
  to_account_id: string;
  received_amount: string;
  received_currency: string;
  received_date: string;
  received_description: string;
};

export const SIDE_VALUES = {
  from: {
    account: 'from_account_id',
    amount: 'sent_amount',
    currency: 'sent_currency',
    date: 'sent_date',
    description: 'sent_description',
  },
  to: {
    account: 'to_account_id',
    amount: 'received_amount',
    currency: 'received_currency',
    date: 'received_date',
    description: 'received_description',
  },
} as const;
export type Side = keyof typeof SIDE_VALUES;

export function typeOf(
  from: AccountChoice | undefined,
  to: AccountChoice | undefined,
  sentCurrency: string,
  receivedCurrency: string,
): TransferType {
  const cashSides = [from, to].filter((account) => account?.institution_kind === 'cash').length;
  if (from && to && cashSides === 1) return 'atm';
  return sentCurrency && receivedCurrency && sentCurrency !== receivedCurrency ? 'fx' : 'transfer';
}

const numberOrAsTypedForBackendToName = (value: string) => (Number.isNaN(Number(value)) ? value : Number(value));

export function transferInput(values: Partial<TransferValues>): Record<string, unknown> {
  const input: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(values)) {
    if (key === 'type') input[key] = value;
    else if (!value) input[key] = null;
    else if (key.endsWith('_account_id') || key.endsWith('_amount'))
      input[key] = numberOrAsTypedForBackendToName(value);
    else input[key] = value;
  }
  return input;
}

export function sideAmount(amount: number | null | undefined, currency: string | null | undefined): string | null {
  return amount == null ? null : `${formatAmount(amount)} ${currency ?? ''}`.trim();
}

export function candidateAmount(candidate: TransferListRow): string {
  return (
    sideAmount(candidate.sent_amount, candidate.sent_currency) ??
    sideAmount(candidate.received_amount, candidate.received_currency) ??
    ''
  );
}
