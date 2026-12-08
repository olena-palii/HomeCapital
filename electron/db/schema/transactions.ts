import { sql } from 'drizzle-orm';
import { check, index, integer, real, sqliteView, text } from 'drizzle-orm/sqlite-core';
import { accounts } from './accounts';
import {
  accountStatuses,
  institutionKinds,
  origins,
  proposalLevels,
  ruleActions,
  ruleTables,
  transactionStatuses,
} from './enums';
import { RATE_MATCHES, convertibleTable, convertedTable } from './baseConverted';

/**
 * The columns of a transaction besides its date, amount, currency, and account. Every value the app takes from the
 * file as the institution wrote it has the prefix `bank_`.
 */
const transactionColumns = () => ({
  /** `HH:mm:ss` in UTC; null when the file has no time. */
  time: text('time'),
  /** `YYYY-MM-DD` as the file wrote it, in the time zone of its format. */
  bank_date: text('bank_date').notNull(),
  /** `HH:mm:ss` as the file wrote it; null when the file has no time. */
  bank_time: text('bank_time'),
  bank_description: text('bank_description'),
  bank_transaction_id: text('bank_transaction_id'),
  /** The payment symbols of a Czech bank: variabilní, konstantní, and specifický, as written, leading zeros kept. */
  bank_variable_symbol: text('bank_variable_symbol'),
  bank_constant_symbol: text('bank_constant_symbol'),
  bank_specific_symbol: text('bank_specific_symbol'),
  bank_reference: text('bank_reference'),
  bank_status: text('bank_status'),
  bank_direction: text('bank_direction'),
  /** The type the bank gives the operation: deposit, tax, top-up. */
  bank_transaction_type: text('bank_transaction_type'),
  bank_counterparty: text('bank_counterparty'),
  bank_counterparty_account: text('bank_counterparty_account'),
  /** The amount in the currency of the purchase or the payment, signed. */
  bank_original_amount: real('bank_original_amount'),
  bank_original_currency: text('bank_original_currency'),
  /** The rate the bank converted at, as it wrote it. */
  bank_exchange_rate: real('bank_exchange_rate'),
  bank_balance_after: real('bank_balance_after'),
  bank_category: text('bank_category'),
  /** The commission the bank took, as written. */
  bank_commission_amount: real('bank_commission_amount'),
  /** Null when the file gives none: the commission is then in the currency of the transaction. */
  bank_commission_currency: text('bank_commission_currency'),
  /** Who pays the fees of a payment, as written: OUR, SHA, or BEN. */
  bank_commission_type: text('bank_commission_type'),
  bank_commission_description: text('bank_commission_description'),
  bank_counterparty_amount: real('bank_counterparty_amount'),
  bank_counterparty_currency: text('bank_counterparty_currency'),
  /** What the banks on the way took, as the file writes it: `20,00 USD, 0,00 USD`. */
  bank_external_commission: text('bank_external_commission'),
  bank_asset: text('bank_asset'),
  bank_quantity: real('bank_quantity'),
  bank_price: real('bank_price'),
});

/**
 * One movement of money on an account, as an imported statement has it: evidence, never edited. The amount is
 * signed: below zero is money out.
 */
export const transactions = convertibleTable(
  'transactions',
  {
    /** A code of the catalog. */
    original_currency: text('original_currency').notNull(),
    account_id: integer('account_id')
      .notNull()
      .references(() => accounts.id),
    ...transactionColumns(),
    /** When the user ignored the transaction, in seconds; none while it is not ignored. */
    ignored_at: integer('ignored_at'),
  },
  (t) => [
    index('transactions_account_bank_id').on(t.account_id, t.bank_transaction_id),
    index('transactions_account_bank_date').on(t.account_id, t.bank_date),
    check(
      'transactions_bank_original',
      sql`(${t.bank_original_amount} is null) = (${t.bank_original_currency} is null)`,
    ),
    check(
      'transactions_bank_counterparty',
      sql`(${t.bank_counterparty_amount} is null) = (${t.bank_counterparty_currency} is null)`,
    ),
    check(
      'transactions_bank_commission',
      sql`${t.bank_commission_currency} is null or ${t.bank_commission_amount} is not null`,
    ),
  ],
);

export const transactionsConverted = convertedTable(transactions, 'transactions_converted');

/**
 * Transactions once per default currency, with the converted amount, the account, its institution, and the status
 * worked out from `transaction_records`: ignored while ignored, approved when its records add up to its amount at two
 * decimals, pending otherwise. A transaction that is not converted, as one in a crypto currency, has no amount.
 */
export const transactionsView = sqliteView('transactions_list', {
  id: integer('id').notNull(),
  created_at: integer('created_at').notNull(),
  updated_at: integer('updated_at'),
  origin: text('origin', { enum: origins }).notNull(),
  date: text('date').notNull(),
  original_amount: real('original_amount').notNull(),
  original_currency: text('original_currency').notNull(),
  account_id: integer('account_id').notNull(),
  ...transactionColumns(),
  ignored_at: integer('ignored_at'),
  /** How many records were made of the transaction. */
  records: integer('records').notNull(),
  /** What its records add up to, signed. */
  linked_amount: real('linked_amount').notNull(),
  status: text('status', { enum: transactionStatuses }).notNull(),
  /** When it was ignored, or when its newest record was made; none for a transaction without either. */
  status_at: integer('status_at'),
  currency: text('currency').notNull(),
  amount: real('amount'),
  rate_match: text('rate_match', { enum: RATE_MATCHES }),
  institution_id: integer('institution_id').notNull(),
  institution_name: text('institution_name').notNull(),
  institution_kind: text('institution_kind', { enum: institutionKinds }).notNull(),
  account_name: text('account_name').notNull(),
  account_number: text('account_number'),
  iban: text('iban'),
  account_currency: text('account_currency'),
  account_status: text('account_status', { enum: accountStatuses }).notNull(),
  /** The proposal of a pending transaction without records: none for any other, and for one without a candidate. */
  proposal_action: text('proposal_action', { enum: ruleActions }),
  proposal_table: text('proposal_table', { enum: ruleTables }),
  /** `Expense · Groceries`, `Ignore`, `3 options` for a Choice, or `Several matches` for a Conflict. */
  proposal_label: text('proposal_label'),
  /** Of a pending transaction without records only. */
  proposal_level: text('proposal_level', { enum: proposalLevels }),
}).as(
  sql`select t.*, coalesce(r.records, 0) as records, coalesce(r.linked_amount, 0) as linked_amount, case when t.ignored_at is not null then 'ignored' when r.records > 0 and round(r.linked_amount, 2) = round(t.original_amount, 2) then 'approved' else 'pending' end as status, coalesce(t.ignored_at, r.status_at) as status_at, c.currency as currency, tc.amount as amount, tc.rate_match as rate_match, i.id as institution_id, i.name as institution_name, i.kind as institution_kind, a.name as account_name, a.account_number as account_number, a.iban as iban, a.currency as account_currency, a.status as account_status, case when p.results = 1 then p.action end as proposal_action, case when p.results = 1 then p."table" end as proposal_table, case when p.results = 1 then p.result when p.results > p.fewest then 'Several matches' when p.results > 1 then p.results || ' options' end as proposal_label, case when t.ignored_at is not null or coalesce(r.records, 0) > 0 then null when p.results is null then 'unmatched' when p.results > p.fewest then 'conflict' when p.results > 1 then 'choice' when p.sure then 'sure' else 'suggestion' end as proposal_level from transactions t join accounts a on a.id = t.account_id join institutions i on i.id = a.institution_id join (select code as currency from currencies where "default" = 1) c left join transactions_converted tc on tc.source_id = t.id and tc.currency = c.currency left join (select transaction_id, count(*) as records, sum(adds) as linked_amount, max(created_at) as status_at from transaction_records group by transaction_id) r on r.transaction_id = t.id left join transaction_proposals p on p.transaction_id = t.id`,
);
