import { sql } from 'drizzle-orm';
import { check, index, integer, sqliteView, text, unique } from 'drizzle-orm/sqlite-core';
import { accounts } from './accounts';
import { origins, statementOperations } from './enums';
import { statementImports } from './statementImports';
import { transactions } from './transactions';
import { baseTable } from './base';

/** The period of one account inside a statement import. */
export const statements = baseTable(
  'statements',
  {
    import_id: integer('import_id')
      .notNull()
      .references(() => statementImports.id, { onDelete: 'cascade' }),
    account_id: integer('account_id')
      .notNull()
      .references(() => accounts.id, { onDelete: 'cascade' }),
    period_from: text('period_from').notNull(),
    period_to: text('period_to').notNull(),
  },
  (t) => [check('statements_period', sql`${t.period_to} >= ${t.period_from}`)],
);

/**
 * What a statement did to a transaction: created it, updated it (filled values or a new status), or changed it
 * (another value than the stored one). `changes` holds each written field with its value before and after:
 * `{"bank_category": [null, "5411"]}`; null for `created`.
 */
export const statementTransactions = baseTable(
  'statement_transactions',
  {
    statement_id: integer('statement_id')
      .notNull()
      .references(() => statements.id, { onDelete: 'cascade' }),
    transaction_id: integer('transaction_id')
      .notNull()
      .references(() => transactions.id, { onDelete: 'cascade' }),
    operation: text('operation', { enum: statementOperations }).notNull(),
    changes: text('changes', { mode: 'json' }).$type<Record<string, [unknown, unknown]>>(),
    /**
     * The number of the file row the transaction was read from, the first row after the header being 1: two
     * transactions two steps made of one row have the same. Null for a row stored before it was kept.
     */
    row: integer('row'),
  },
  (t) => [
    unique('statement_transactions_statement_transaction').on(t.statement_id, t.transaction_id),
    index('statement_transactions_transaction').on(t.transaction_id),
  ],
);

/** Counts of the operations of one import, by its id. */
const operationCount = (operation: string) =>
  sql.raw(
    `(select count(*) from statement_transactions st join statements s on s.id = st.statement_id where s.import_id = si.id and st.operation = '${operation}') as ${operation}`,
  );

/**
 * Statement imports with their institution, the accounts of their statements, the period from the earliest start to
 * the latest end of their statements, and the counts of the transactions they created, updated, and changed.
 * `one_account_id` is the account of an import with statements of one account; null with several.
 */
export const statementImportsView = sqliteView('statement_imports_list', {
  id: integer('id').notNull(),
  created_at: integer('created_at').notNull(),
  updated_at: integer('updated_at'),
  origin: text('origin', { enum: origins }).notNull(),
  imported_at: integer('imported_at').notNull(),
  file_name: text('file_name').notNull(),
  institution_id: integer('institution_id').notNull(),
  institution_name: text('institution_name').notNull(),
  accounts: integer('accounts').notNull(),
  one_account_id: integer('one_account_id'),
  period_from: text('period_from').notNull(),
  period_to: text('period_to').notNull(),
  created: integer('created').notNull(),
  updated: integer('updated').notNull(),
  changed: integer('changed').notNull(),
}).as(
  sql`select si.id, si.created_at, si.updated_at, si.origin, si.created_at as imported_at, si.file_name, si.institution_id, i.name as institution_name, (select count(distinct s.account_id) from statements s where s.import_id = si.id) as accounts, (select case when count(distinct s.account_id) = 1 then min(s.account_id) end from statements s where s.import_id = si.id) as one_account_id, (select min(s.period_from) from statements s where s.import_id = si.id) as period_from, (select max(s.period_to) from statements s where s.import_id = si.id) as period_to, ${operationCount('created')}, ${operationCount('updated')}, ${operationCount('changed')} from statement_imports si join institutions i on i.id = si.institution_id`,
);
