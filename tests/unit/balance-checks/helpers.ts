import type { BalanceCheckListOptions, BalanceCheckRow } from '@services';
import { balanceSetup, unwrap } from '../account-balances/helpers';
import { importOperations } from '../account-balances/statements';

export { importOperations, unwrap };

/** The whole calendar year 2025. */
export const YEAR_2025 = { from: '2025-01-01', to: '2025-12-31' };

/** The setup of the account balances with the balance checks; today is 2026-03-15. */
export function checkSetup() {
  const setup = balanceSetup();
  const { services } = setup;
  const checks = services.balanceChecks;
  /** The rows of the page. */
  const rows = (options: BalanceCheckListOptions = {}): BalanceCheckRow[] => checks.list(options).items;
  /** Another account, of Monobank unless told otherwise. */
  const account = (input: Record<string, unknown>) =>
    unwrap(services.accounts.create({ institution_id: setup.bank.id, ...input }));
  return { ...setup, checks, rows, account };
}

/** Rows as `institution account currency`, in the order given. */
export function names(rows: BalanceCheckRow[]): string[] {
  return rows.map((row) => `${row.institution_name} ${row.account_name} ${row.currency}`);
}

/**
 * A statement of an account over a period, with one operation on its first day.
 * @returns the id of the statement import.
 */
export function statement(
  services: Parameters<typeof importOperations>[0],
  accountId: number,
  from: string,
  to: string,
  fileName = 'statement.csv',
): number {
  return importOperations(services, accountId, [{ date: from, amount: 1 }], {
    period: { from, to },
    file_name: fileName,
  });
}
