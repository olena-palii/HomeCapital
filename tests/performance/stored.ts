import { expect } from 'vitest';
import type { createServices, FeeKind, FeeRecordTable, FeeService } from '@services';
import { importOperations, setStartBalance } from '../unit/account-balances/statements';
import { unwrap } from '../unit/helpers';

/** A service whose rows are imported and listed. */
type Importer = {
  import(data: string[][]): { failed: number; duplicates: number };
  list(options: object): { items: { id: number }[] };
};

const ALL = { sortBy: 'id', sortOrder: 'asc', size: Number.MAX_SAFE_INTEGER };

/**
 * Imports rows that are all new and gives the id each was stored as, in file order.
 * @param service - the service of the table.
 * @param data - the rows, header first; every row must be stored.
 * @returns the ids of the new rows.
 */
export function importedIds(service: Importer, data: string[][]): number[] {
  const before = new Set(service.list(ALL).items.map((row) => row.id));
  expect(service.import(data)).toMatchObject({ failed: 0, duplicates: 0 });
  return service
    .list(ALL)
    .items.map((row) => row.id)
    .filter((id) => !before.has(id));
}

/**
 * Links each fee to its record, and checks every link was made.
 * @param fees - the service of the fees.
 * @param kind - commissions or taxes.
 * @param links - per link the id of the fee, the table of the record, and the id of the record.
 */
export function linkFees(fees: FeeService, kind: FeeKind, links: [number, FeeRecordTable, number][]): void {
  for (const [feeId, table, id] of links) unwrap(fees.link(kind, [feeId], table, id));
}

/**
 * Gives every account what the reports read its balance from: a start balance and a transaction at the end of every
 * month after it, so it holds 1000 EUR and more; every third account also holds USD.
 * @param services - the services of `createServices`.
 * @param accountIds - the accounts, in the order their amounts grow.
 * @param monthEnds - the last day of every month, oldest first.
 */
export function storeAccountHistory(
  services: ReturnType<typeof createServices>,
  accountIds: number[],
  monthEnds: string[],
): void {
  const [first, ...later] = monthEnds;
  accountIds.forEach((id, a) => {
    const currencies = a % 3 === 0 ? ['EUR', 'USD'] : ['EUR'];
    for (const currency of currencies) {
      const amount = currency === 'EUR' ? 1000 + a * 10 : 500;
      setStartBalance(services, id, { date: first, amount, currency });
    }
    importOperations(
      services,
      id,
      later.flatMap((date) => currencies.map((currency) => ({ date, amount: 1, currency }))),
    );
  });
}
