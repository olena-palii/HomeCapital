import type { StatementImportOptions, StatementStep } from '@services';
import type { DrizzleDB } from '@db';
import { unwrap } from '../helpers';
import { addAccount, addBank, addRate, newBalanceServices } from '../balances/helpers';
import type { BalanceServices } from '../balances/helpers';

export { addAccount, addBank, addRate, newBalanceServices as newServices };
export type Services = BalanceServices;

export function setup(db?: DrizzleDB) {
  const services = newBalanceServices(db);
  const mono = addBank(services, 'Monobank');
  const black = addAccount(services, {
    institution_id: mono.id,
    name: 'Black',
    currency: 'EUR',
    account_number: '26201234',
  });
  const main = addAccount(services, { institution_id: mono.id, name: 'Main', account_number: '26205678' });
  return { services, mono, black, main };
}

export const HEADER = ['date', 'original_amount', 'original_currency', 'bank_description', 'bank_transaction_id'];

export function row(values: Partial<Record<string, string>> = {}): string[] {
  const cells: Record<string, string> = {
    date: '2026-03-10',
    original_amount: '10',
    original_currency: 'EUR',
    bank_description: 'Coffee',
    bank_transaction_id: '',
    ...values,
  };
  return HEADER.map((column) => cells[column] ?? '');
}

export function stepOf(rows: string[][], name = 'Transactions', columns?: Record<string, string>): StatementStep {
  const [header = []] = rows;
  return { name, rows, columns: columns ?? Object.fromEntries(header.map((h) => [h, h])) };
}

export function oneStep(data: string[][], columns?: Record<string, string>): StatementStep[] {
  return [stepOf(data, 'Transactions', columns)];
}

export function importSteps(
  services: Services,
  institutionId: number,
  accountId: number | undefined,
  steps: StatementStep[],
  options: Partial<StatementImportOptions> = {},
) {
  return unwrap(
    services.transactions.importStatement(steps, {
      institution_id: institutionId,
      ...(accountId === undefined ? {} : { account_id: accountId }),
      file_name: 'statement.csv',
      ...options,
    }),
  );
}

export function importInto(
  services: Services,
  institutionId: number,
  accountId: number | undefined,
  data: string[][],
  { columns, ...options }: Partial<StatementImportOptions> & { columns?: Record<string, string> } = {},
) {
  return importSteps(services, institutionId, accountId, oneStep(data, columns), options);
}

export function stored(services: Services) {
  return services.transactions
    .list({ size: 1000, sortBy: 'id', sortOrder: 'asc' })
    .items.map(({ id, created_at, updated_at, origin, ...rest }) => {
      void id;
      void created_at;
      void updated_at;
      void origin;
      return rest;
    });
}

export function picked(services: Services, keys: string[]) {
  return stored(services).map((transaction) =>
    Object.fromEntries(keys.map((key) => [key, (transaction as Record<string, unknown>)[key]])),
  );
}

export function errorOf(failedRows: string[][], index: number): string {
  const cells = failedRows[index];
  return cells[cells.length - 1];
}
