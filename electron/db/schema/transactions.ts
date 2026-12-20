import { eq, getTableColumns, sql } from 'drizzle-orm';
import { check, index, integer, real, sqliteView, text } from 'drizzle-orm/sqlite-core';
import { accounts } from './accounts';
import {
  accountStatuses,
  institutionKinds,
  origins,
  proposalLevels,
  reviewReasons,
  ruleActions,
  ruleTables,
  transactionStatuses,
} from './enums';
import { RATE_MATCHES, convertibleTable, convertedTable } from './baseConverted';
import { transactionOrder } from './transactionOrder';

const transactionColumns = () => ({
  time: text('time'),
  utc_datetime: text('utc_datetime'),
  statement_position: integer('statement_position'),
  bank_description: text('bank_description'),
  bank_transaction_id: text('bank_transaction_id'),
  bank_variable_symbol: text('bank_variable_symbol'),
  bank_constant_symbol: text('bank_constant_symbol'),
  bank_specific_symbol: text('bank_specific_symbol'),
  bank_reference: text('bank_reference'),
  bank_status: text('bank_status'),
  bank_direction: text('bank_direction'),
  bank_transaction_type: text('bank_transaction_type'),
  bank_counterparty: text('bank_counterparty'),
  bank_counterparty_account: text('bank_counterparty_account'),
  bank_original_amount: real('bank_original_amount'),
  bank_original_currency: text('bank_original_currency'),
  bank_exchange_rate: real('bank_exchange_rate'),
  bank_balance_after: real('bank_balance_after'),
  bank_category: text('bank_category'),
  bank_commission_amount: real('bank_commission_amount'),
  bank_commission_currency: text('bank_commission_currency'),
  bank_commission_type: text('bank_commission_type'),
  bank_commission_description: text('bank_commission_description'),
  bank_counterparty_amount: real('bank_counterparty_amount'),
  bank_counterparty_currency: text('bank_counterparty_currency'),
  bank_external_commission: text('bank_external_commission'),
  bank_asset: text('bank_asset'),
  bank_quantity: real('bank_quantity'),
  bank_price: real('bank_price'),
});

export const transactions = convertibleTable(
  'transactions',
  {
    original_currency: text('original_currency').notNull(),
    account_id: integer('account_id')
      .notNull()
      .references(() => accounts.id),
    ...transactionColumns(),
    ignored_at: integer('ignored_at'),
  },
  (t) => [
    index('transactions_account_bank_id').on(t.account_id, t.bank_transaction_id),
    index('transactions_account_date').on(t.account_id, t.date),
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

const listColumns = () => ({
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
  sequence: integer('sequence').notNull(),
  direction: text('direction', { enum: ['in', 'out'] }).notNull(),
  records: integer('records').notNull(),
  linked_amount: real('linked_amount').notNull(),
  status: text('status', { enum: transactionStatuses }).notNull(),
  review: text('review', { enum: reviewReasons }),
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
});

const answeredAt = `(select a.created_at from approval_items ai join approvals a on a.id = ai.approval_id where ai.transaction_id = t.id and ai.action in ('category', 'kept') and exists (select 1 from transaction_records x where x.transaction_id = ai.transaction_id and x.id = ai.record_key))`;

const listSelect = `select t.*, case when t.original_amount >= 0 then 'in' else 'out' end as direction, coalesce(r.records, 0) as records, coalesce(r.linked_amount, 0) as linked_amount, case when v.transaction_id is not null then 'pending' when t.ignored_at is not null then 'ignored' when r.records > 0 and round(r.linked_amount, 2) = round(t.original_amount, 2) then 'approved' else 'pending' end as status, case when v.transaction_id is null then null when v.bank then 'bank' else 'vacation' end as review, coalesce(t.ignored_at, ${answeredAt}, r.status_at) as status_at, c.currency as currency, tc.amount as amount, tc.rate_match as rate_match, i.id as institution_id, i.name as institution_name, i.kind as institution_kind, a.name as account_name, a.account_number as account_number, a.iban as iban, a.currency as account_currency, a.status as account_status, o.sequence as sequence`;
const listFrom = ` from transactions t join accounts a on a.id = t.account_id join institutions i on i.id = a.institution_id join transaction_order o on o.transaction_id = t.id join (select code as currency from currencies where "default" = 1) c left join transactions_converted tc on tc.source_id = t.id and tc.currency = c.currency left join (select transaction_id, count(*) as records, sum(adds) as linked_amount, max(created_at) as status_at from transaction_records group by transaction_id) r on r.transaction_id = t.id left join (select transaction_id, max(reason = 'bank') as bank from open_reviews group by transaction_id) v on v.transaction_id = t.id`;
const proposalSelect = `, case when p.results = 1 then p.action end as proposal_action, case when p.results = 1 then p."table" end as proposal_table, p.label as proposal_label, case when (t.ignored_at is not null or coalesce(r.records, 0) > 0) and v.transaction_id is null then null else coalesce(p.level, 'unmatched') end as proposal_level`;
const proposalJoin = ` left join transaction_proposals p on p.transaction_id = t.id`;

export const transactionsView = sqliteView('transactions_list', {
  ...listColumns(),
  proposal_action: text('proposal_action', { enum: ruleActions }),
  proposal_table: text('proposal_table', { enum: ruleTables }),
  proposal_label: text('proposal_label'),
  proposal_level: text('proposal_level', { enum: proposalLevels }),
}).as(sql.raw(listSelect + proposalSelect + listFrom + proposalJoin));

export const transactionsPlainView = sqliteView('transactions_plain', listColumns()).as(sql.raw(listSelect + listFrom));

export const transactionsOrderedView = sqliteView('transactions_ordered').as((qb) =>
  qb
    .select({ ...getTableColumns(transactions), sequence: transactionOrder.sequence })
    .from(transactions)
    .innerJoin(transactionOrder, eq(transactionOrder.transaction_id, transactions.id)),
);
