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
  type: 'account',
  last_four: null,
  status: 'active',
  created_at: 0,
  updated_at: 0,
  origin: 'manual',
  ...fields,
});

export const BLACK = account(1, 'Black');
export const WHITE = account(2, 'White', { type: 'card', last_four: '1234' });
export const KORUNA = account(3, 'Koruna', { currency: 'CZK' });
export const WALLET = account(4, 'Wallet', { institution_id: 0, institution_name: 'Cash', institution_kind: 'cash' });
const BINANCE = { institution_id: 5, institution_name: 'Binance', institution_kind: 'exchange' as const };
/** The account of money of the crypto exchange Binance. */
export const EURO = account(5, 'Euro', { ...BINANCE, label: 'Binance - Euro' });
/** The crypto account of the crypto exchange Binance. */
export const SPOT = account(6, 'Spot', { ...BINANCE, label: 'Binance - Spot', type: 'crypto' });
/** The crypto account of the crypto exchange Ledger. */
export const LEDGER = account(7, 'Vault', {
  institution_id: 6,
  institution_name: 'Ledger',
  institution_kind: 'exchange',
  label: 'Ledger - Vault',
  type: 'crypto',
});
/** The accounts with those of crypto exchanges after them. */
export const CRYPTO_ACCOUNTS = [WALLET, BLACK, WHITE, KORUNA, EURO, SPOT, LEDGER];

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
  incoming_id: id * 10 + 1,
  to_account_id: 2,
  to_account: 'Monobank - White •• 1234',
  to: WHITE,
  received_date: '2025-03-10',
  received_amount: 100,
  received_currency: 'EUR',
  received_description: null,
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

/** A stored purchase: 95 EUR sent from Euro of Binance, 0.00123456 BTC received on Spot, which is not converted. */
export const purchase = (id: number, fields: Partial<TransferRow> = {}): TransferRow =>
  transfer(id, {
    type: 'crypto',
    from_account_id: EURO.id,
    from_account: EURO.label,
    from: EURO,
    sent_amount: 95,
    sent_converted: 95,
    sent_description: 'Bought',
    to_account_id: SPOT.id,
    to_account: SPOT.label,
    to: SPOT,
    received_amount: 0.00123456,
    received_currency: 'BTC',
    received_converted: null,
    received_rate_match: null,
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
