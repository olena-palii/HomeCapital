import { expect } from 'vitest';
import type { createServices, FeeKind, FeeRecordTable, FeeService } from '@services';
import { importOperations, setStartBalance } from '../unit/account-balances/statements';
import { unwrap } from '../unit/helpers';

type Importer = {
  import(data: string[][]): { failed: number; duplicates: number };
  list(options: object): { items: { id: number }[] };
};

const ALL = { sortBy: 'id', sortOrder: 'asc', size: Number.MAX_SAFE_INTEGER };

export function importedIds(service: Importer, data: string[][]): number[] {
  const before = new Set(service.list(ALL).items.map((row) => row.id));
  expect(service.import(data)).toMatchObject({ failed: 0, duplicates: 0 });
  return service
    .list(ALL)
    .items.map((row) => row.id)
    .filter((id) => !before.has(id));
}

export function linkFees(fees: FeeService, kind: FeeKind, links: [number, FeeRecordTable, number][]): void {
  for (const [feeId, table, id] of links) unwrap(fees.link(kind, [feeId], table, id));
}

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
