import type { Api } from '@ipc/contract';

export type TransferRow = Awaited<ReturnType<Api['transfers']['list']>>['items'][number];
export type AccountChoice = Awaited<ReturnType<Api['accounts']['choices']>>[number];

/** An account as `accounts.choices()` answers it: of Monobank unless given. */
export const account = (id: number, name: string, fields: Partial<AccountChoice> = {}): AccountChoice => ({
  id,
  institution_id: 1,
  institution_name: 'Monobank',
  institution_kind: 'bank',
  name,
  label: `Monobank - ${name}`,
  currency: null,
  account_number: null,
  iban: null,
  status: 'active',
  created_at: 0,
  updated_at: 0,
  origin: 'manual',
  ...fields,
});

export const BLACK = account(1, 'Black');
export const WHITE = account(2, 'White', { account_number: '26201234' });
export const KORUNA = account(3, 'Koruna', { currency: 'CZK' });
export const WALLET = account(4, 'Wallet', { institution_id: 0, institution_name: 'Cash', institution_kind: 'cash' });
/** In the order `accounts.choices()` gives them: Cash first. */
export const ACCOUNTS = [WALLET, BLACK, WHITE, KORUNA];

/** A stored transfer of 100 EUR sent from Black and received on White on 2025-03-10. */
export const transfer = (id: number, fields: Partial<TransferRow> = {}): TransferRow => ({
  id,
  date: '2025-03-10',
  type: 'transfer',
  outgoing_id: id * 10,
  from_account_id: 1,
  from_account: 'Monobank - Black',
  from: BLACK,
  sent_date: '2025-03-10',
  sent_amount: 100,
  sent_currency: 'EUR',
  sent_description: 'Rent',
  sent_transaction_id: null,
  incoming_id: id * 10 + 1,
  to_account_id: 2,
  to_account: 'Monobank - White 26••••1234',
  to: WHITE,
  received_date: '2025-03-10',
  received_amount: 100,
  received_currency: 'EUR',
  received_description: null,
  received_transaction_id: null,
  transaction_sequence: null,
  currency: 'EUR',
  sent_converted: 100,
  sent_rate_match: 'exact',
  received_converted: 100,
  received_rate_match: 'exact',
  created_at: 0,
  updated_at: 0,
  origin: 'manual',
  ...fields,
});

/** The columns of a side that does not exist. */
const NO_INCOMING = {
  incoming_id: null,
  to_account_id: null,
  to_account: null,
  to: null,
  received_date: null,
  received_amount: null,
  received_currency: null,
  received_description: null,
  received_converted: null,
  received_rate_match: null,
};
const NO_OUTGOING = {
  outgoing_id: null,
  from_account_id: null,
  from_account: null,
  from: null,
  sent_date: null,
  sent_amount: null,
  sent_currency: null,
  sent_description: null,
  sent_converted: null,
  sent_rate_match: null,
};

/** A transfer with only an outgoing side. */
export const outgoing = (id: number, fields: Partial<TransferRow> = {}) =>
  transfer(id, { ...NO_INCOMING, sent_description: 'Withdrawn', ...fields });

/** A transfer with only an incoming side. */
export const incoming = (id: number, fields: Partial<TransferRow> = {}) =>
  transfer(id, { ...NO_OUTGOING, received_description: 'Got', ...fields });

/** Every currency with its name, as the Currency fields list them. */
export const CURRENCIES = ['EUR', 'USD', 'CZK'].map((code) => ({ code, name: code }));
