import { CASH_INSTITUTION_ID } from '@services';
import type { DrizzleDB } from '@db';
import { unwrap } from '../helpers';
import { addAccount, addBank, addRate, newBalanceServices, NOW } from '../balances/helpers';
import type { BalanceServices } from '../balances/helpers';
import { importOperations } from '../account-balances/statements';

export { addRate, NOW, unwrap };
export type Services = BalanceServices;

export type DebtInput = {
  name?: string;
  direction?: 'lent' | 'borrowed';
  currency?: string;
  amount?: number;
  to_repay?: number;
  start?: string;
  deadline?: string | null;
};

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

export type Row = { date: string; amount: number; description?: string; currency?: string };

export function debtsSetup(db?: DrizzleDB, now: () => Date = () => NOW) {
  const services = newBalanceServices(db, now);
  const mono = addBank(services, 'Monobank');
  const main = addAccount(services, { institution_id: mono.id, name: 'Main' });
  const wallet = addAccount(services, { institution_id: CASH_INSTITUTION_ID, name: 'Wallet' });
  const statementImportIds: number[] = [];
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
    statementImportIds.push(imported);
    return services.transactions
      .list({ size: 10_000, sortBy: 'id', sortOrder: 'asc' })
      .items.filter((t) => !before.has(t.id))
      .map((t) => t.id);
  };
  const undoLastImport = () => unwrap(services.statementImports.batchDelete([statementImportIds.pop() as number]));
  const tx = (row: Row, accountId = main.id) => importRows(accountId, [row])[0];
  const open = (transactionId: number, values: Record<string, unknown> = {}) => {
    unwrap(services.transactionLinks.create(transactionId, 'debt_records', { kind: 'opening', ...values }));
    const debt = services.debts.list({ size: 1000 }).items.find((row) => row.opening_transaction_id === transactionId);
    if (!debt) throw new Error(`No debt of ${transactionId}`);
    return debt;
  };
  const repay = (transactionId: number, debtId: number, amount?: number) => {
    const tx = services.transactions.statusOf(transactionId);
    if (!tx) throw new Error(`No transaction ${transactionId}`);
    return services.transactionLinks.create(transactionId, 'debt_records', {
      kind: 'repayment',
      debt_id: debtId,
      original_amount: amount ?? Math.abs(tx.original_amount - tx.linked_amount),
    });
  };
  const statusOf = (id: number) => services.transactions.statusOf(id)?.status;
  return { services, mono, main, wallet, importRows, tx, open, repay, statusOf, undoLastImport };
}
