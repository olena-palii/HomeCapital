import { CASH_INSTITUTION_ID } from '@services';
import type { DrizzleDB } from '@db';
import { unwrap } from '../helpers';
import { addAccount, addBank, addRate, newBalanceServices, NOW } from '../balances/helpers';
import type { BalanceServices } from '../balances/helpers';
import { importOperations } from '../account-balances/statements';

export { addRate, NOW, unwrap };
export type Services = BalanceServices;

/** The values of a debt added by hand: Lent 500 EUR from 2026-03-01 unless told otherwise. */
export type DebtInput = {
  name?: string;
  direction?: 'lent' | 'borrowed';
  currency?: string;
  amount?: number;
  to_repay?: number;
  start?: string;
  deadline?: string | null;
};

/** Adds a debt by hand, as Add of the page Debts does. */
export function addDebt(services: Services, input: DebtInput = {}) {
  return unwrap(
    services.debts.create({
      name: 'Anna 2026-03',
      direction: 'lent',
      currency: 'EUR',
      amount: 500,
      start: '2026-03-01',
      ...input,
    }),
  );
}

/** A row of a statement: a signed amount in EUR on a date, with the description of the bank. */
export type Row = { date: string; amount: number; description?: string; currency?: string };

/**
 * Services with the bank Monobank and its multi-currency account Main, and the multi-currency account Wallet of
 * Cash; today is 2026-03-15.
 * @param db - the database: a new one in memory when not given.
 * @param now - the clock.
 */
export function debtsSetup(db?: DrizzleDB, now: () => Date = () => NOW) {
  const services = newBalanceServices(db, now);
  const mono = addBank(services, 'Monobank');
  const main = addAccount(services, { institution_id: mono.id, name: 'Main' });
  const wallet = addAccount(services, { institution_id: CASH_INSTITUTION_ID, name: 'Wallet' });
  /** Imports rows of an account and returns the ids of their transactions, in the order of the rows. */
  const imports: number[] = [];
  const importRows = (accountId: number, rows: Row[]): number[] => {
    const before = new Set(services.transactions.list({ size: 10_000 }).items.map((t) => t.id));
    const imported = importOperations(
      services,
      accountId,
      rows.map((row) => ({
        date: row.date,
        amount: row.amount,
        currency: row.currency,
        values: { bank_description: row.description ?? '' },
      })),
    );
    imports.push(imported);
    return services.transactions
      .list({ size: 10_000, sortBy: 'id', sortOrder: 'asc' })
      .items.filter((t) => !before.has(t.id))
      .map((t) => t.id);
  };
  /** Deletes the last statement import, with its transactions and their records. */
  const undoLastImport = () => unwrap(services.statementImports.batchDelete([imports.pop() as number]));
  /** Imports one row of Main and returns its transaction. */
  const tx = (row: Row, accountId = main.id) => importRows(accountId, [row])[0];
  /** Opens a debt of a transaction, as New record → Debt does; returns the debt. */
  const open = (transactionId: number, values: Record<string, unknown> = {}) => {
    unwrap(services.transactionLinks.create(transactionId, 'debt_records', { kind: 'opening', ...values }));
    const debt = services.debts.list({ size: 1000 }).items.find((row) => row.opening_transaction_id === transactionId);
    if (!debt) throw new Error(`No debt of ${transactionId}`);
    return debt;
  };
  /** Makes a repayment of a debt of a transaction, of the whole transaction unless told otherwise. */
  const repay = (transactionId: number, debtId: number, amount?: number) => {
    const tx = services.transactions.statusOf(transactionId);
    if (!tx) throw new Error(`No transaction ${transactionId}`);
    return services.transactionLinks.create(transactionId, 'debt_records', {
      kind: 'repayment',
      debt_id: debtId,
      original_amount: amount ?? Math.abs(tx.original_amount - tx.linked_amount),
    });
  };
  /** The status of a transaction. */
  const statusOf = (id: number) => services.transactions.statusOf(id)?.status;
  return { services, mono, main, wallet, importRows, tx, open, repay, statusOf, undoLastImport };
}
