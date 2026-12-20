import type { FilterOptions, InvestmentOperation, ReadRepository } from '@db';
import type { ListSummary } from './core';

const NO_MATCHING_IDS = [-1];

export const tradeLockedFields = (institution: 'broker_id' | 'exchange_id') =>
  ['date', 'original_currency', institution, 'operation'] as const;

export type TradeSummary = { buy: ListSummary; sell: ListSummary };

export function priceOf(amount: number, quantity: number, decimals: number): number {
  const scale = 10 ** decimals;
  return Math.round((amount / quantity) * scale) / scale;
}

export function tradeSummary<T extends { operation: InvestmentOperation; amount: number | null }>(
  converted: ReadRepository<T>,
  filter: FilterOptions<T>,
): TradeSummary {
  const currency = String((filter.filter as Record<string, unknown> | undefined)?.currency);
  const part = (operation: InvestmentOperation): ListSummary => {
    const totals = converted.totals({
      ...filter,
      filter: { ...filter.filter, operation } as Partial<T>,
      column: 'amount',
    });
    return { totalAmount: totals.sum, currency, unconverted: totals.count - totals.filled, count: totals.count };
  };
  return { buy: part('buy'), sell: part('sell') };
}

export function unconvertedTradeSummary<T extends { operation: InvestmentOperation; original_amount: number }>(
  stored: ReadRepository<T>,
  filter: FilterOptions<T>,
  currency: string,
): TradeSummary {
  const part = (operation: InvestmentOperation): ListSummary => {
    const { count } = stored.totals({
      ...filter,
      filter: { ...filter.filter, operation } as Partial<T>,
      column: 'original_amount',
    });
    return { totalAmount: 0, currency, unconverted: count, count };
  };
  return { buy: part('buy'), sell: part('sell') };
}

export function byAsset<T extends { id: number }, C extends keyof T & string>(
  options: FilterOptions<T>,
  repository: ReadRepository<T>,
  column: C,
  labels: unknown[] | undefined,
  idsOf: (labels: string[]) => number[],
  idsMatching: (term: string) => number[],
): FilterOptions<T> {
  const oneOf = [...(options.oneOf ?? [])];
  const given = (labels ?? []).filter((label): label is string => typeof label === 'string' && label.trim() !== '');
  if (given.length > 0) {
    const ids = idsOf(given);
    oneOf.push({ column, values: ids.length > 0 ? ids : NO_MATCHING_IDS });
  }
  const { search } = options;
  if (search) {
    const assetIds = idsMatching(search.term);
    const found = [
      ...repository.export({ selection: { search }, sort: [] }),
      ...(assetIds.length > 0
        ? repository.export({
            selection: { oneOf: [{ column, values: assetIds }] },
            sort: [],
          })
        : []),
    ];
    oneOf.push({
      column: 'id',
      values: found.length > 0 ? [...new Set(found.map((row) => row.id))] : NO_MATCHING_IDS,
    });
  }
  return { ...options, search: undefined, oneOf: oneOf.length > 0 ? oneOf : undefined };
}
