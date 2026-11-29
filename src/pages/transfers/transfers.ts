import type { AccountChoice, TransferDto, TransferListRow } from '@services';
import { formatAmount, formatQuantity } from '../../format/formatters';

/** The types a transfer can have. */
export type TransferType = TransferDto['type'];

/** The values of a transfer as its dialog holds them: an empty text is a value not set. */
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

/** The values of each side of a transfer, by what they are. */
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

/** The type a transfer with both sides is, by its accounts and currencies: ATM, else FX, else Transfer. */
export function typeOf(
  from: AccountChoice | undefined,
  to: AccountChoice | undefined,
  sentCurrency: string,
  receivedCurrency: string,
): TransferType {
  const cash = [from, to].filter((account) => account?.institution_kind === 'cash').length;
  if (from && to && cash === 1) return 'atm';
  return sentCurrency && receivedCurrency && sentCurrency !== receivedCurrency ? 'fx' : 'transfer';
}

/**
 * The values of a transfer as the backend takes them: ids and amounts as numbers, an empty value as none. Text that
 * is not a number goes as typed, so the backend names it.
 * @param values - the values of the form, or some of them.
 */
export function transferInput(values: Partial<TransferValues>): Record<string, unknown> {
  const input: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(values)) {
    if (key === 'type') input[key] = value;
    else if (!value) input[key] = null;
    else if (key.endsWith('_account_id') || key.endsWith('_amount'))
      input[key] = Number.isNaN(Number(value)) ? value : Number(value);
    else input[key] = value;
  }
  return input;
}

/** Whether a side is in a crypto currency: its account is a crypto account. */
export const onCrypto = (account: Pick<AccountChoice, 'type'> | null | undefined) => account?.type === 'crypto';

/**
 * The amount of a side with the code of its currency: `2,500.00 CZK`, or the quantity of a crypto currency,
 * `0.00123456 BTC`; nothing for a side that does not exist.
 * @param crypto - whether the side is in a crypto currency.
 */
export function sideAmount(
  amount: number | null | undefined,
  currency: string | null | undefined,
  crypto = false,
): string | null {
  const shown = amount == null ? null : crypto ? formatQuantity(amount) : formatAmount(amount);
  return shown === null ? null : `${shown} ${currency ?? ''}`.trim();
}

/** The amount of the only side of a candidate, with the code of its currency: `2,500.00 CZK`. */
export function candidateAmount(candidate: TransferListRow): string {
  return (
    sideAmount(candidate.sent_amount, candidate.sent_currency, onCrypto(candidate.from)) ??
    sideAmount(candidate.received_amount, candidate.received_currency, onCrypto(candidate.to)) ??
    ''
  );
}
