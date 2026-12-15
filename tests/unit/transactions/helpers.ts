import type { StatementImportOptions, StatementStep } from '@services';
import type { DrizzleDB } from '@db';
import { unwrap } from '../helpers';
import { addAccount, addBank, addRate, newBalanceServices } from '../balances/helpers';
import type { BalanceServices } from '../balances/helpers';

export { addAccount, addBank, addRate, newBalanceServices as newServices };
export type Services = BalanceServices;

/**
 * Services with the bank Monobank and its EUR account Black 26••••1234 and multi-currency account Main 26••••5678.
 * @param db - the database: a new one in memory when not given.
 */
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

/** Header of a statement file whose columns go by their field keys. */
export const HEADER = ['date', 'original_amount', 'original_currency', 'bank_description', 'bank_transaction_id'];

/** A row of `HEADER`: by default 10 EUR on 2026-03-10, `Coffee`, without an id. */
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

/**
 * A step of a statement: its rows, header first, read by `columns`; by default every header is the field it names.
 * @param rows - the header, then the rows.
 * @param name - the name of the step.
 * @param columns - header -> field key.
 */
export function stepOf(rows: string[][], name = 'Transactions', columns?: Record<string, string>): StatementStep {
  const [header = []] = rows;
  return { name, rows, columns: columns ?? Object.fromEntries(header.map((h) => [h, h])) };
}

/** A statement file read as one step: by `columns` of the options, or every header as the field it names. */
export function oneStep(data: string[][], columns?: Record<string, string>): StatementStep[] {
  return [stepOf(data, 'Transactions', columns)];
}

/** Imports the steps of a statement file and returns the result. */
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

/** Imports a statement file of one account as one step and returns the result. */
export function importInto(
  services: Services,
  institutionId: number,
  accountId: number | undefined,
  data: string[][],
  { columns, ...options }: Partial<StatementImportOptions> & { columns?: Record<string, string> } = {},
) {
  return importSteps(services, institutionId, accountId, oneStep(data, columns), options);
}

/** The stored transactions, oldest first, without ids and system columns. */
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

/** The values of `stored` that a test looks at. */
export function picked(services: Services, keys: string[]) {
  return stored(services).map((transaction) =>
    Object.fromEntries(keys.map((key) => [key, (transaction as Record<string, unknown>)[key]])),
  );
}

/** The reason a row of an error table failed with: its last cell. */
export function errorOf(failedRows: string[][], index: number): string {
  const cells = failedRows[index];
  return cells[cells.length - 1];
}
