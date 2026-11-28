import { errorNotDefaultCurrency, errorRequired } from './errors';
import type { Issue } from './errors';

/** Difference between two values and its percentage. */
export type Difference = { diff: number; diff_percent: number };

/**
 * Percentage `part` is of `base`.
 * @param part - the part.
 * @param base - the whole.
 * @returns not rounded; 0 when `base` is 0.
 */
export function percentage(part: number, base: number): number {
  return base === 0 ? 0 : (part / base) * 100;
}

/**
 * The shares of the parts of a whole that may hold refunds: a share is counted among what is above zero.
 * @param parts - the amounts of the parts, each with its sign.
 * @returns per part, its percentage of the sum of the positive parts, not rounded; `null` for a part below zero,
 * which has no share; 0 when no part is above zero.
 */
export function shares(parts: number[]): (number | null)[] {
  const base = parts.reduce((sum, part) => (part > 0 ? sum + part : sum), 0);
  return parts.map((part) => (part < 0 ? null : percentage(part, base)));
}

/**
 * The share of one part of a whole whose positive parts add up to `base`.
 * @param part - the amount of the part, with its sign.
 * @param base - the sum of the positive parts.
 * @returns its percentage of `base`, not rounded; `null` for a part below zero; 0 when `base` is 0.
 */
export function shareOf(part: number, base: number): number | null {
  return part < 0 ? null : percentage(part, base);
}

/**
 * Value divided by a divisor, such as a number of months.
 * @param value - the value.
 * @param divisor - the divisor.
 * @returns not rounded; 0 when `divisor` is 0.
 */
export function divide(value: number, divisor: number): number {
  return divisor === 0 ? 0 : value / divisor;
}

/**
 * Change from a first value to a second one.
 * @param first - the base value.
 * @param second - the compared value.
 * @returns `diff = second - first` and its percentage of `first`; a change from 0 to another value is 100%, and from 0
 * to 0 is 0%.
 */
export function compare(first: number, second: number): Difference {
  const diff = second - first;
  if (first === 0) return { diff, diff_percent: diff === 0 ? 0 : 100 };
  return { diff, diff_percent: percentage(diff, first) };
}

/**
 * Checks a report currency.
 * @param currency - currency code.
 * @param defaults - codes of the default currencies.
 * @returns issues on `currency`; empty for a default currency.
 */
export function currencyIssues(currency: string, defaults: string[]): Issue[] {
  if (!currency) return [{ field: 'currency', message: errorRequired('currency') }];
  if (!defaults.includes(currency)) return [{ field: 'currency', message: errorNotDefaultCurrency(currency) }];
  return [];
}

/**
 * Issues of a nested option, named after it: `date_from` of `first` becomes `first.date_from`.
 * @param name - option name.
 * @param issues - its issues.
 * @returns the issues with prefixed fields.
 */
export function prefixed(name: string, issues: Issue[]): Issue[] {
  return issues.map((i) => ({ ...i, field: i.field ? `${name}.${i.field}` : name }));
}
