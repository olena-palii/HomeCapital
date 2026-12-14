import type { BalanceCheckListOptions, BalanceCheckRow } from '@services';
import { balanceSetup, unwrap } from '../account-balances/helpers';
import { importOperations } from '../account-balances/statements';

export { importOperations, unwrap };

/** The whole calendar year 2025. */
export const YEAR_2025 = { from: '2025-01-01', to: '2025-12-31' };

/** The setup of the account balances with the balance checks; today is 2026-03-15 unless told otherwise. */
export function checkSetup(now?: Date) {
  const setup = balanceSetup(now);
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

/**
 * A statement of a bank over a period whose one row, on its first day, is money out of an account of the bank and
 * money in on an account of another institution.
 * @returns the id of the statement import.
 */
export function bothSides(
  services: Parameters<typeof importOperations>[0],
  accountId: number,
  otherId: number,
  from: string,
  to: string,
  amount = 1,
): number {
  const header = ['date', 'original_amount', 'original_currency', 'account_id'];
  const columns = Object.fromEntries(header.map((key) => [key, key]));
  const side = (id: number, signed: number) => [header, [from, String(signed), 'EUR', String(id)]];
  const result = unwrap(
    services.transactions.importStatement(
      [
        { name: 'Transactions', rows: side(accountId, -amount), columns },
        { name: 'P2P to exchange', rows: side(otherId, amount), columns },
      ],
      {
        institution_id: services.accounts.get(accountId)!.institution_id,
        file_name: 'bank.csv',
        period: { from, to },
      },
    ),
  );
  return result.statement_import_id!;
}

/** The account Main of the crypto exchange Binance. */
export function addExchangeAccount(services: Parameters<typeof importOperations>[0]) {
  const exchange = unwrap(services.institutions.create({ name: 'Binance', kind: 'exchange' }));
  return unwrap(services.accounts.create({ institution_id: exchange.id, name: 'Main' }));
}
