import type { AmountRange } from '@services';

/** The bounds of an amount filter as its two fields hold them: the text typed. */
export type AmountRangeText = { from: string; to: string };

/**
 * The bounds of an amount filter as the backend takes them.
 * @param text - the text of the two fields.
 * @returns the bounds that are numbers; none when neither is.
 */
export function amountRange({ from, to }: AmountRangeText): AmountRange | undefined {
  const bound = (text: string) => (text === '' || Number.isNaN(Number(text)) ? undefined : Number(text));
  const range = { from: bound(from), to: bound(to) };
  if (range.from === undefined && range.to === undefined) return undefined;
  return Object.fromEntries(Object.entries(range).filter(([, value]) => value !== undefined));
}

/**
 * The `amount_range` of a backend query: nothing when no bound is typed.
 * @param text - the text of the two fields.
 * @returns the part of the query.
 */
export function amountRangeQuery(text: AmountRangeText): { amount_range?: AmountRange } {
  const range = amountRange(text);
  return range ? { amount_range: range } : {};
}
