import type { FilterOptions, InvestmentOperation, ReadRepository } from '@db';
import type { ListSummary } from './core';

/** The totals of the matching trades: of the buys and of the sales, each counting its own trades. */
export type TradeSummary = { buy: ListSummary; sell: ListSummary };

/**
 * The proceeds of a trade of stocks or of crypto currencies: quantity × price, rounded to cents.
 * @param quantity - units bought or sold.
 * @param price - price of one unit.
 */
export function proceeds(quantity: number, price: number): number {
  return Math.round(quantity * price * 100) / 100;
}

/**
 * The proceeds an update writes: worked out again from the quantity and the price, the new ones or the stored.
 * @param patch - the values of the update.
 * @param stored - the trade as stored.
 * @returns the proceeds to write; none when the quantity or the price is not a number.
 */
export function proceedsOf(
  patch: { quantity?: unknown; price?: unknown },
  stored: { quantity: number; price: number },
): { original_amount?: number } {
  const quantity = patch.quantity ?? stored.quantity;
  const price = patch.price ?? stored.price;
  return typeof quantity === 'number' && typeof price === 'number'
    ? { original_amount: proceeds(quantity, price) }
    : {};
}

/**
 * The buys and the sales of the matching trades summed apart in a default currency, each with the trades it counts.
 * @param converted - the list view, with the converted amounts.
 * @param filter - the filter of the list, with the currency.
 */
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

/**
 * The buys and the sales of the matching trades in a currency they are not converted into: every one unconverted.
 * @param stored - the table of the trades.
 * @param filter - the filter of the list.
 * @param currency - the currency asked for.
 */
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

/**
 * Narrows a repository filter of trades by what they bought or sold, and lets its search also find a trade by the
 * label of that: the ticker of a stock, or the code and the name of a crypto currency.
 * @param options - the repository filter of the list.
 * @param repository - the table of the trades.
 * @param column - the column that points at what a trade bought or sold.
 * @param labels - the labels the filter keeps, as typed; blank ones are left out.
 * @param idsOf - the ids the given labels name.
 * @param idsMatching - the ids whose label contains a search term.
 * @returns the filter, with the search turned into the ids it finds.
 */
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
    // Nothing has any of the labels: no trade matches.
    oneOf.push({ column, values: ids.length > 0 ? ids : [-1] });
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
    // No trade matches: no id does.
    oneOf.push({
      column: 'id',
      values: found.length > 0 ? [...new Set(found.map((row) => row.id))] : [-1],
    });
  }
  return { ...options, search: undefined, oneOf: oneOf.length > 0 ? oneOf : undefined };
}
