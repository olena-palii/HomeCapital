import type { BalanceCheckListOptions, BalanceCheckRow } from '@services';
import { balanceSetup, unwrap } from '../account-balances/helpers';
import { importOperations } from '../account-balances/statements';

export { importOperations, unwrap };

export const YEAR_2025 = { from: '2025-01-01', to: '2025-12-31' };

export function checkSetup(now?: Date) {
  const setup = balanceSetup(now);
  const { services } = setup;
  const checks = services.balanceChecks;
  const rows = (options: BalanceCheckListOptions = {}): BalanceCheckRow[] => checks.list(options).items;
  const monobankAccountUnlessTold = (input: Record<string, unknown>) =>
    unwrap(services.accounts.create({ institution_id: setup.bank.id, ...input }));
  return { ...setup, checks, rows, account: monobankAccountUnlessTold };
}

export function names(rows: BalanceCheckRow[]): string[] {
  return rows.map((row) => `${row.institution_name} ${row.account_name} ${row.currency}`);
}

export function statement(
  services: Parameters<typeof importOperations>[0],
  accountId: number,
  from: string,
  to: string,
  fileName = 'statement.csv',
): number {
  const oneOperationOnTheFirstDay = [{ date: from, amount: 1 }];
  const statementImportId = importOperations(services, accountId, oneOperationOnTheFirstDay, {
    period: { from, to },
    file_name: fileName,
  });
  return statementImportId;
}

export function bothSides(
  services: Parameters<typeof importOperations>[0],
  bankAccountId: number,
  otherInstitutionAccountId: number,
  from: string,
  to: string,
  amount = 1,
): number {
  const header = ['date', 'original_amount', 'original_currency', 'account_id'];
  const columns = Object.fromEntries(header.map((key) => [key, key]));
  const rowOnTheFirstDay = (id: number, signed: number) => [header, [from, String(signed), 'EUR', String(id)]];
  const result = unwrap(
    services.transactions.importStatement(
      [
        { name: 'Transactions', rows: rowOnTheFirstDay(bankAccountId, -amount), columns },
        { name: 'P2P to exchange', rows: rowOnTheFirstDay(otherInstitutionAccountId, amount), columns },
      ],
      {
        institution_id: services.accounts.get(bankAccountId)!.institution_id,
        file_name: 'bank.csv',
        period: { from, to },
      },
    ),
  );
  return result.statement_import_id!;
}

export function addExchangeAccount(services: Parameters<typeof importOperations>[0]) {
  const exchange = unwrap(services.institutions.create({ name: 'Binance', kind: 'exchange' }));
  return unwrap(services.accounts.create({ institution_id: exchange.id, name: 'Main' }));
}
