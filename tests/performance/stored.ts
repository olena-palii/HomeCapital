import { expect } from 'vitest';
import type { FeeKind, FeeRecordTable, FeeService } from '@services';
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
