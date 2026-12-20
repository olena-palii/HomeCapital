import type { AmountRange } from '@services';

export type AmountRangeText = { from: string; to: string };

export function amountRange({ from, to }: AmountRangeText): AmountRange | undefined {
  const bound = (text: string) => (text === '' || Number.isNaN(Number(text)) ? undefined : Number(text));
  const range = { from: bound(from), to: bound(to) };
  if (range.from === undefined && range.to === undefined) return undefined;
  return Object.fromEntries(Object.entries(range).filter(([, value]) => value !== undefined));
}

export function amountRangeQuery(text: AmountRangeText): { amount_range?: AmountRange } {
  const range = amountRange(text);
  return range ? { amount_range: range } : {};
}
